import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { GroupName, GroupSelect } from '../components/groups'
import { Badge, Empty, Field, numOrUndef, Sheet, strOrUndef } from '../components/ui'
import { db, idsWhere, remove, stamp, touched } from '../lib/db'
import { addDays, formatDate, grazingDays, pastureState, todayISO, type PastureState } from '../lib/logic'
import type { Grazing, Pasture } from '../lib/types'

function StateBadge({ s }: { s: PastureState }) {
  if (s.kind === 'otlatiliyor') {
    const late = s.plannedLeft !== undefined && s.plannedLeft < 0
    return <Badge tone={late ? 'red' : 'blue'}>Otlatılıyor · {s.days}. gün{s.plannedLeft !== undefined ? (late ? ` (${-s.plannedLeft} gün gecikti)` : ` (${s.plannedLeft} gün kaldı)`) : ''}</Badge>
  }
  if (s.kind === 'dinleniyor') return <Badge tone="amber">Dinleniyor · {s.left} gün kaldı</Badge>
  return <Badge tone="green">Hazır{s.days !== undefined ? ` · ${s.days} gündür boş` : ''}</Badge>
}

export default function Pastures() {
  const pastures = useLiveQuery(() => db.pastures.orderBy('name').toArray()) ?? []
  const grazings = useLiveQuery(() => db.grazings.orderBy('startDate').reverse().toArray()) ?? []
  const [edit, setEdit] = useState<Pasture | 'new' | null>(null)
  const [move, setMove] = useState<{ pasture: Pasture; from?: Grazing } | null>(null)
  const [end, setEnd] = useState<Grazing | null>(null)
  const today = todayISO()
  const states = new Map(pastures.map((p) => [p.id, pastureState(p, grazings, today)]))
  const name = (id: string) => pastures.find((p) => p.id === id)?.name ?? '-'
  const ready = pastures.filter((p) => states.get(p.id)?.kind === 'hazir')

  return (
    <div className="stack">
      <div className="toolbar">
        <span className="muted">{pastures.length} otlak · {ready.length} hazır</span>
        <button type="button" className="btn" onClick={() => setEdit('new')}>+ Otlak</button>
      </div>
      {pastures.length === 0 && <Empty>Otlak/parsel ekleyin; hangi sürünün nerede, ne kadar kaldığını ve dinlenme sürelerini takip edin.</Empty>}
      {pastures.length > 0 && (
        <ul className="list card">
          {pastures.map((p) => {
            const s = states.get(p.id)!
            return (
              <li key={p.id} className="row block">
                <div className="row-top">
                  <button type="button" className="row-main link" onClick={() => setEdit(p)}>
                    <span><b>{p.name}</b>{p.areaDecare ? ` · ${p.areaDecare} dönüm` : ''}</span>
                    <small>Dinlenme süresi {p.restDays} gün{s.kind === 'otlatiliyor' ? <> · <GroupName id={s.grazing.groupId} />{s.grazing.headCount ? ` (${s.grazing.headCount} baş)` : ''}</> : ''}</small>
                  </button>
                  <StateBadge s={s} />
                </div>
                <div className="actions left">
                  {s.kind === 'otlatiliyor' ? (
                    <>
                      <button type="button" className="btn small" onClick={() => setMove({ pasture: p, from: s.grazing })}>Başka otlağa taşı</button>
                      <button type="button" className="btn ghost small" onClick={() => setEnd(s.grazing)}>Otlatmayı bitir</button>
                    </>
                  ) : (
                    <button type="button" className={s.kind === 'hazir' ? 'btn small' : 'btn ghost small'} onClick={() => setMove({ pasture: p })}>Sürüyü buraya al</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <section className="card">
        <h2>Otlatma geçmişi</h2>
        {grazings.length === 0 ? <Empty>Kayıt yok.</Empty> : (
          <ul className="list">
            {grazings.slice(0, 100).map((g) => (
              <li key={g.id} className="row">
                <div className="row-main">
                  <span>{name(g.pastureId)} · <GroupName id={g.groupId} /></span>
                  <small>{formatDate(g.startDate)} – {g.endDate ? formatDate(g.endDate) : 'devam ediyor'} · {grazingDays(g, today)} gün{g.headCount ? ` · ${g.headCount} baş` : ''}</small>
                </div>
                <button type="button" className="icon-btn" aria-label="Sil" onClick={async () => { if (confirm('Otlatma kaydı silinsin mi?')) await remove('grazings', g.id) }}>🗑</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {edit && <PastureForm pasture={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {move && <StartGrazing pastures={pastures} target={move.pasture} from={move.from} onClose={() => setMove(null)} />}
      {end && <EndGrazing g={end} onClose={() => setEnd(null)} />}
    </div>
  )
}

function PastureForm({ pasture, onClose }: { pasture?: Pasture; onClose: () => void }) {
  const [name, setName] = useState(pasture?.name ?? '')
  const [area, setArea] = useState(pasture?.areaDecare?.toString() ?? '')
  const [rest, setRest] = useState(pasture?.restDays.toString() ?? '30')
  const [notes, setNotes] = useState(pasture?.notes ?? '')
  async function save(e: FormEvent) {
    e.preventDefault()
    const data = { name: name.trim(), areaDecare: numOrUndef(area), restDays: numOrUndef(rest) ?? 30, notes: strOrUndef(notes) }
    if (pasture) await db.pastures.update(pasture.id, touched(data))
    else await db.pastures.add(stamp<Pasture>(data))
    onClose()
  }
  return (
    <Sheet title={pasture ? 'Otlağı düzenle' : 'Yeni otlak'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Ad *"><input value={name} onChange={(e) => setName(e.target.value)} required placeholder="ör. Dere kenarı, Kuzey yamaç" /></Field>
        <div className="grid2">
          <Field label="Alan (dönüm)"><input inputMode="decimal" value={area} onChange={(e) => setArea(e.target.value)} /></Field>
          <Field label="Dinlenme süresi (gün)" hint="Otun yeniden büyümesi için; genelde 25–45 gün"><input inputMode="numeric" value={rest} onChange={(e) => setRest(e.target.value)} /></Field>
        </div>
        <Field label="Notlar"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Su kaynağı, çit durumu..." /></Field>
        <div className="actions">
          {pasture && <button type="button" className="btn ghost danger" onClick={async () => {
            if (!confirm(`${pasture.name} ve otlatma geçmişi silinsin mi?`)) return
            await remove('grazings', await idsWhere('grazings', 'pastureId', pasture.id))
            await remove('pastures', pasture.id)
            onClose()
          }}>Sil</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

function StartGrazing({ pastures, target, from, onClose }: { pastures: Pasture[]; target: Pasture; from?: Grazing; onClose: () => void }) {
  const [pastureId, setPastureId] = useState(from ? '' : target.id)
  const [groupId, setGroupId] = useState(from?.groupId ?? '')
  const [heads, setHeads] = useState(from?.headCount?.toString() ?? '')
  const [date, setDate] = useState(todayISO())
  const [planned, setPlanned] = useState('7')
  async function save(e: FormEvent) {
    e.preventDefault()
    await db.transaction('rw', db.grazings, async () => {
      if (from) await db.grazings.update(from.id, touched({ endDate: date }))
      await db.grazings.add(stamp<Grazing>({ pastureId, groupId: strOrUndef(groupId), headCount: numOrUndef(heads), startDate: date, plannedDays: numOrUndef(planned) }))
    })
    onClose()
  }
  const p = numOrUndef(planned)
  return (
    <Sheet title={from ? `${target.name} → başka otlak` : `${target.name}: otlatma başlat`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {from && (
          <Field label="Yeni otlak *">
            <select value={pastureId} onChange={(e) => setPastureId(e.target.value)} required>
              <option value="">Seçin</option>
              {pastures.filter((x) => x.id !== target.id).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
        )}
        <div className="grid2">
          <Field label="Grup"><GroupSelect value={groupId} onChange={setGroupId} /></Field>
          <Field label="Baş sayısı"><input inputMode="numeric" value={heads} onChange={(e) => setHeads(e.target.value)} /></Field>
        </div>
        <div className="grid2">
          <Field label="Giriş tarihi"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Planlanan süre (gün)" hint={p ? `Çıkış: ${formatDate(addDays(date, p))}` : undefined}><input inputMode="numeric" value={planned} onChange={(e) => setPlanned(e.target.value)} /></Field>
        </div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

function EndGrazing({ g, onClose }: { g: Grazing; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  return (
    <Sheet title="Otlatmayı bitir" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); await db.grazings.update(g.id, touched({ endDate: date })); onClose() }}>
        <Field label="Çıkış tarihi"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
