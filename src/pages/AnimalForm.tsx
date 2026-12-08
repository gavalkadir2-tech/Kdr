import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { GroupSelect } from '../components/groups'
import { VoiceButton } from '../components/scan'
import { AnimalSelect, Field, numOrUndef, strOrUndef } from '../components/ui'
import { db, stamp, touched } from '../lib/db'
import { todayISO } from '../lib/logic'
import type { Animal, AnimalStatus, Sex, Transaction } from '../lib/types'

export const BREEDS = ['Akkaraman', 'Morkaraman', 'İvesi (Awassi)', 'Kıvırcık', 'Merinos', 'Sakız', 'Dağlıç', 'Karayaka', 'Norduz', 'Romanov', 'Melez']

interface FormState {
  tag: string; name: string; breed: string; sex: Sex; birthDate: string; motherId: string; fatherId: string
  birthWeight: string; status: AnimalStatus; notes: string; groupId: string; buyPrice: string; buyDate: string; seller: string
}
const EMPTY: FormState = { tag: '', name: '', breed: '', sex: 'disi', birthDate: '', motherId: '', fatherId: '', birthWeight: '', status: 'aktif', notes: '', groupId: '', buyPrice: '', buyDate: '', seller: '' }

function toForm(a?: Animal): FormState {
  if (!a) return EMPTY
  return {
    tag: a.tag, name: a.name ?? '', breed: a.breed ?? '', sex: a.sex, birthDate: a.birthDate ?? '',
    motherId: a.motherId ?? '', fatherId: a.fatherId ?? '', birthWeight: a.birthWeight?.toString() ?? '',
    status: a.status, notes: a.notes ?? '', groupId: a.groupId ?? '', buyPrice: '', buyDate: '', seller: '',
  }
}

export default function AnimalForm() {
  const { id } = useParams()
  // Düzenlemede kayıt yüklenene kadar bekle; yeni kayıtta null döner.
  const existing = useLiveQuery(async () => (id ? (await db.animals.get(id)) ?? null : null), [id])
  if (existing === undefined) return null
  return <AnimalFormInner key={id ?? 'yeni'} id={id} existing={existing ?? undefined} />
}

function AnimalFormInner({ id, existing }: { id?: string; existing?: Animal }) {
  const nav = useNavigate()
  const [f, setF] = useState<FormState>(() => toForm(existing))
  const [error, setError] = useState('')

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setF((s) => ({ ...s, [k]: v }))

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    const tag = f.tag.trim().toUpperCase()
    const dup = await db.animals.where('tag').equals(tag).first()
    if (dup && dup.id !== id) {
      setError(`${tag} küpe numarası zaten kayıtlı.`)
      return
    }
    const data = {
      tag, name: strOrUndef(f.name), breed: strOrUndef(f.breed), sex: f.sex, birthDate: strOrUndef(f.birthDate),
      motherId: strOrUndef(f.motherId), fatherId: strOrUndef(f.fatherId), birthWeight: numOrUndef(f.birthWeight),
      status: f.status, notes: strOrUndef(f.notes), groupId: strOrUndef(f.groupId),
    }
    if (id) {
      await db.animals.update(id, touched(data))
      nav(`/hayvanlar/${id}`, { replace: true })
    } else {
      const a = stamp<Animal>(data)
      await db.animals.add(a)
      const price = numOrUndef(f.buyPrice)
      if (price) {
        await db.transactions.add(stamp<Transaction>({
          date: f.buyDate || todayISO(), type: 'gider', category: 'Hayvan alımı', amount: price, animalId: a.id, party: strOrUndef(f.seller),
        }))
      }
      nav(`/hayvanlar/${a.id}`, { replace: true })
    }
  }

  return (
    <form className="card stack" onSubmit={save}>
      <h2>{id ? 'Hayvanı düzenle' : 'Yeni hayvan'}</h2>
      <Field label="Küpe / kulak numarası *">
        <input value={f.tag} onChange={(e) => set('tag', e.target.value)} required autoFocus placeholder="TR 06 0012345" />
      </Field>
      <Field label="Ad (isteğe bağlı)"><input value={f.name} onChange={(e) => set('name', e.target.value)} /></Field>
      <div className="grid2">
        <Field label="Cinsiyet *">
          <select value={f.sex} onChange={(e) => set('sex', e.target.value as Sex)}>
            <option value="disi">Dişi</option>
            <option value="erkek">Erkek</option>
          </select>
        </Field>
        <Field label="Cins / ırk">
          <input list="breeds" value={f.breed} onChange={(e) => set('breed', e.target.value)} />
          <datalist id="breeds">{BREEDS.map((b) => <option key={b} value={b} />)}</datalist>
        </Field>
      </div>
      <div className="grid2">
        <Field label="Doğum tarihi"><input type="date" value={f.birthDate} onChange={(e) => set('birthDate', e.target.value)} /></Field>
        <Field label="Doğum ağırlığı (kg)"><input inputMode="decimal" value={f.birthWeight} onChange={(e) => set('birthWeight', e.target.value)} /></Field>
      </div>
      <div className="grid2">
        <Field label="Ana"><AnimalSelect sex="disi" value={f.motherId} onChange={(v) => set('motherId', v)} placeholder="Bilinmiyor" excludeId={id} /></Field>
        <Field label="Baba"><AnimalSelect sex="erkek" value={f.fatherId} onChange={(v) => set('fatherId', v)} placeholder="Bilinmiyor" excludeId={id} /></Field>
      </div>
      <Field label="Grup"><GroupSelect value={f.groupId} onChange={(v) => set('groupId', v)} empty="Grupsuz" /></Field>
      {id && (
        <Field label="Durum">
          <select value={f.status} onChange={(e) => set('status', e.target.value as AnimalStatus)}>
            <option value="aktif">Aktif</option>
            <option value="satildi">Satıldı</option>
            <option value="oldu">Öldü</option>
          </select>
        </Field>
      )}
      {!id && (
        <details>
          <summary>Satın alındıysa</summary>
          <div className="grid2">
            <Field label="Alış fiyatı (TL)"><input inputMode="decimal" value={f.buyPrice} onChange={(e) => set('buyPrice', e.target.value)} /></Field>
            <Field label="Alış tarihi"><input type="date" value={f.buyDate} onChange={(e) => set('buyDate', e.target.value)} /></Field>
          </div>
          <Field label="Satıcı"><input value={f.seller} onChange={(e) => set('seller', e.target.value)} /></Field>
        </details>
      )}
      <Field label="Notlar"><textarea rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      <VoiceButton onText={(t) => setF((s) => ({ ...s, notes: (s.notes ? s.notes + ' ' : '') + t }))} />
      {error && <p className="danger">{error}</p>}
      <div className="actions">
        <button type="button" className="btn ghost" onClick={() => nav(-1)}>Vazgeç</button>
        <button className="btn">Kaydet</button>
      </div>
    </form>
  )
}
