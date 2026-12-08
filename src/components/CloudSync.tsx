import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type FormEvent } from 'react'
import { currentPushSubscription, disablePush, enablePush } from '../lib/push'
import { supabase } from '../lib/supabase'
import { getFarm, setFarm, syncNow } from '../lib/sync'
import { useSyncStatus } from '../lib/useSync'
import { Field } from './ui'

function trError(msg: string): string {
  if (/invalid login/i.test(msg)) return 'E-posta veya şifre hatalı.'
  if (/email not confirmed/i.test(msg)) return 'E-posta adresiniz henüz onaylanmadı. Gelen kutunuzdaki bağlantıya tıklayın.'
  if (/already registered/i.test(msg)) return 'Bu e-posta ile zaten hesap var, giriş yapın.'
  if (/password should be/i.test(msg)) return 'Şifre en az 6 karakter olmalı.'
  if (/failed to fetch|network/i.test(msg)) return 'İnternet bağlantısı yok.'
  return msg
}

export function CloudSync() {
  const [session, setSession] = useState<Session | null>(null)
  const status = useSyncStatus()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg('')
    try {
      await fn()
    } catch (e) {
      setMsg(trError((e as Error).message))
    } finally {
      setBusy(false)
    }
  }

  if (!session) return <AuthForm busy={busy} msg={msg} run={run} setMsg={setMsg} />

  const farm = getFarm()
  return (
    <div className="stack">
      <p>Giriş: <b>{session.user.email}</b></p>
      {farm ? (
        <>
          <p>Çiftlik: <b>{farm.name}</b></p>
          <InviteCode farmId={farm.id} />
          <p className="muted">
            Durum: {{ kapali: 'kapalı', cevrimdisi: 'çevrimdışı, bağlantı gelince eşitlenecek', esitleniyor: 'eşitleniyor…', tamam: 'güncel', hata: `hata: ${status.error}` }[status.state]}
            {status.lastSyncAt && ` · son eşitleme ${new Date(status.lastSyncAt).toLocaleString('tr-TR')}`}
          </p>
          <PushToggle busy={busy} run={run} />
          <div className="actions left">
            <button type="button" className="btn" disabled={busy} onClick={() => run(syncNow)}>Şimdi eşitle</button>
            <button type="button" className="btn ghost" onClick={() => { if (confirm('Bu cihaz çiftlikten ayrılsın mı? Yerel veriler silinmez.')) setFarm(undefined) }}>Çiftlikten ayrıl</button>
          </div>
        </>
      ) : (
        <FarmSetup busy={busy} run={run} />
      )}
      {msg && <p className="danger">{msg}</p>}
      <button type="button" className="btn ghost small" onClick={() => run(async () => { await supabase.auth.signOut(); setFarm(undefined) })}>Çıkış yap</button>
    </div>
  )
}

function AuthForm({ busy, msg, run, setMsg }: { busy: boolean; msg: string; run: (fn: () => Promise<void>) => Promise<void>; setMsg: (m: string) => void }) {
  const [mode, setMode] = useState<'giris' | 'kayit'>('giris')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  function submit(e: FormEvent) {
    e.preventDefault()
    void run(async () => {
      if (mode === 'giris') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
      } else {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split('#')[0] } })
        if (error) throw error
        if (!data.session) setMsg('Kayıt alındı. E-postanıza gelen onay bağlantısına tıklayıp buradan giriş yapın.')
      }
    })
  }

  return (
    <form className="stack" onSubmit={submit}>
      <p>Verilerinizi buluta yedeklemek ve başka cihazlarla (ör. çobanınızın telefonu) paylaşmak için giriş yapın. Uygulama girişsiz de çalışmaya devam eder.</p>
      <div className="chips">
        <button type="button" className={mode === 'giris' ? 'chip on' : 'chip'} onClick={() => setMode('giris')}>Giriş</button>
        <button type="button" className={mode === 'kayit' ? 'chip on' : 'chip'} onClick={() => setMode('kayit')}>Yeni hesap</button>
      </div>
      <Field label="E-posta"><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
      <Field label="Şifre"><input type="password" autoComplete={mode === 'giris' ? 'current-password' : 'new-password'} minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
      {msg && <p className={msg.startsWith('Kayıt alındı') ? '' : 'danger'}>{msg}</p>}
      <button className="btn" disabled={busy}>{mode === 'giris' ? 'Giriş yap' : 'Hesap oluştur'}</button>
    </form>
  )
}

function FarmSetup({ busy, run }: { busy: boolean; run: (fn: () => Promise<void>) => Promise<void> }) {
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  return (
    <div className="stack">
      <p>Yeni bir çiftlik oluşturun (bu cihazdaki veriler buluta yüklenir) ya da size verilen davet koduyla mevcut çiftliğe katılın.</p>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        const { data, error } = await supabase.rpc('create_farm', { farm_name: name.trim() })
        if (error) throw error
        setFarm({ id: data.id, name: data.name })
        await syncNow()
      }) }}>
        <input placeholder="Çiftlik adı" value={name} onChange={(e) => setName(e.target.value)} required />
        <button className="btn" disabled={busy}>Oluştur</button>
      </form>
      <form className="toolbar" onSubmit={(e) => { e.preventDefault(); void run(async () => {
        const { data, error } = await supabase.rpc('join_farm', { code })
        if (error) throw error
        setFarm({ id: data.id, name: data.name })
        await syncNow()
      }) }}>
        <input placeholder="Davet kodu" value={code} onChange={(e) => setCode(e.target.value)} required />
        <button className="btn ghost" disabled={busy}>Katıl</button>
      </form>
    </div>
  )
}

function InviteCode({ farmId }: { farmId: string }) {
  const [code, setCode] = useState<string>()
  useEffect(() => {
    supabase.from('farms').select('invite_code').eq('id', farmId).single().then(({ data }) => setCode(data?.invite_code))
  }, [farmId])
  if (!code) return null
  return <p>Davet kodu: <b className="code">{code}</b> <span className="muted">(çobanınız bu kodla katılabilir)</span></p>
}

function PushToggle({ busy, run }: { busy: boolean; run: (fn: () => Promise<void>) => Promise<void> }) {
  const [on, setOn] = useState<boolean>()
  useEffect(() => {
    currentPushSubscription().then((s) => setOn(!!s))
  }, [])
  return (
    <div className="stack">
      <p><b>Sabah bildirimi:</b> {on ? 'açık. Her sabah 07:00\'de bugünün işleri telefona gelir (uygulama kapalı olsa da).' : 'kapalı.'}</p>
      <div className="actions left">
        {on
          ? <button type="button" className="btn ghost small" disabled={busy} onClick={() => run(async () => { await disablePush(); setOn(false) })}>Bildirimi kapat</button>
          : <button type="button" className="btn small" disabled={busy} onClick={() => run(async () => { await enablePush(); setOn(true) })}>Sabah bildirimini aç</button>}
      </div>
    </div>
  )
}
