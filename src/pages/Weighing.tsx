import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type FormEvent } from 'react'
import { ScanButton } from '../components/scan'
import { animalLabel, Empty, Field, numOrUndef } from '../components/ui'
import { db, remove, stamp } from '../lib/db'
import { findByTag } from '../lib/find'
import { formatDate, todayISO } from '../lib/logic'
import type { Animal, WeightRecord } from '../lib/types'

/** Toplu tartım: küpe okut/yaz → kilo yaz → Enter. Sıradaki hayvana hazır. */
export default function Weighing() {
  const [date, setDate] = useState(todayISO())
  const [q, setQ] = useState('')
  const [animal, setAnimal] = useState<Animal>()
  const [choices, setChoices] = useState<Animal[]>([])
  const [kg, setKg] = useState('')
  const [msg, setMsg] = useState('')
  const tagRef = useRef<HTMLInputElement>(null)
  const kgRef = useRef<HTMLInputElement>(null)
  const animals = useLiveQuery(() => db.animals.where('status').equals('aktif').toArray()) ?? []
  const session = useLiveQuery(() => db.weights.where('date').equals(date).reverse().sortBy('createdAt'), [date]) ?? []
  const prev = useLiveQuery(async () => {
    if (!animal) return undefined
    const all = await db.weights.where('animalId').equals(animal.id).sortBy('date')
    return all.filter((w) => w.date < date).at(-1)
  }, [animal?.id, date])
  const byId = new Map(animals.map((a) => [a.id, a]))

  function pick(a: Animal) {
    setAnimal(a)
    setChoices([])
    setMsg('')
    setTimeout(() => kgRef.current?.focus(), 0)
  }

  function find(query: string) {
    const r = findByTag(animals, query)
    setQ(query)
    if (r.length === 1) pick(r[0])
    else if (r.length > 1) setChoices(r.slice(0, 8))
    else setMsg('Bu küpe sürüde bulunamadı.')
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const v = numOrUndef(kg)
    if (!animal || !v) return
    await db.weights.add(stamp<WeightRecord>({ animalId: animal.id, date, kg: v }))
    navigator.vibrate?.(40)
    setMsg(`✓ ${animal.tag}: ${v} kg kaydedildi`)
    setAnimal(undefined)
    setQ('')
    setKg('')
    tagRef.current?.focus()
  }

  const avg = session.length ? session.reduce((s, w) => s + w.kg, 0) / session.length : 0

  return (
    <div className="stack">
      <section className="card stack">
        <div className="row-top"><h2>Toplu tartım</h2><input type="date" className="w-auto" value={date} onChange={(e) => setDate(e.target.value)} /></div>
        {!animal ? (
          <form className="stack" onSubmit={(e) => { e.preventDefault(); find(q) }}>
            <Field label="Küpe no (son haneler yeterli)">
              <div className="toolbar">
                <input ref={tagRef} autoFocus inputMode="text" value={q} onChange={(e) => { setQ(e.target.value); setMsg('') }} enterKeyHint="next" />
                <ScanButton onResult={find} />
                <button className="btn">Bul</button>
              </div>
            </Field>
            {choices.length > 0 && (
              <div className="chips">{choices.map((a) => <button key={a.id} type="button" className="chip" onClick={() => pick(a)}>{animalLabel(a)}</button>)}</div>
            )}
          </form>
        ) : (
          <form className="stack" onSubmit={save}>
            <p><b className="big">{animalLabel(animal)}</b>{prev ? <span className="muted"> · önceki {prev.kg} kg ({formatDate(prev.date)})</span> : null}</p>
            <div className="toolbar">
              <input ref={kgRef} className="big-input" inputMode="decimal" placeholder="kg" value={kg} onChange={(e) => setKg(e.target.value)} enterKeyHint="done" />
              <button className="btn">Kaydet</button>
              <button type="button" className="btn ghost" onClick={() => { setAnimal(undefined); setTimeout(() => tagRef.current?.focus(), 0) }}>Vazgeç</button>
            </div>
            {prev && numOrUndef(kg) && <p className="hint">Fark: {(numOrUndef(kg)! - prev.kg).toFixed(1)} kg</p>}
          </form>
        )}
        {msg && <p className={msg.startsWith('✓') ? 'pos' : 'danger'}>{msg}</p>}
      </section>
      <section className="card">
        <h2>{formatDate(date)} tartımları ({session.length}{session.length ? ` · ort. ${avg.toFixed(1)} kg` : ''})</h2>
        {session.length === 0 ? <Empty>Henüz tartım yok.</Empty> : (
          <ul className="list">
            {session.map((w) => (
              <li key={w.id} className="row">
                <span>{animalLabel(byId.get(w.animalId))}</span>
                <div className="row-side"><b>{w.kg} kg</b></div>
                <button type="button" className="icon-btn" aria-label="Sil" onClick={() => remove('weights', w.id)}>🗑</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
