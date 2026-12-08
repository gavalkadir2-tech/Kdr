import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db, stamp, touched } from '../lib/db'
import { expectedLambingDate, formatDate, todayISO } from '../lib/logic'
import { relationship } from '../lib/performance'
import type { Animal, Breeding, PregnancyResult, Sex } from '../lib/types'
import { AnimalSelect, Field, numOrUndef, Sheet, strOrUndef } from './ui'

export function BreedingForm({ eweId, onClose }: { eweId?: string; onClose: () => void }) {
  const [ewe, setEwe] = useState(eweId ?? '')
  const [ram, setRam] = useState('')
  const [date, setDate] = useState(todayISO())
  const [method, setMethod] = useState<'dogal' | 'suni'>('dogal')
  const [notes, setNotes] = useState('')
  const kin = useLiveQuery(async () => (ewe && ram ? relationship(await db.animals.toArray(), ewe, ram) : undefined), [ewe, ram])

  async function save(e: FormEvent) {
    e.preventDefault()
    if (kin && !confirm(`Akrabalı yetiştirme uyarısı: ${kin}. Yine de kaydedilsin mi?`)) return
    await db.breedings.add(stamp<Breeding>({
      eweId: ewe, ramId: strOrUndef(ram), date, method, pregnancyResult: 'beklemede', notes: strOrUndef(notes),
    }))
    onClose()
  }

  return (
    <Sheet title="Aşım / tohumlama kaydı" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {!eweId && <Field label="Koyun *"><AnimalSelect sex="disi" value={ewe} onChange={setEwe} required /></Field>}
        <Field label="Koç"><AnimalSelect sex="erkek" value={ram} onChange={setRam} placeholder="Bilinmiyor / dışarıdan" /></Field>
        {kin && <p className="alert">⚠️ Akrabalı yetiştirme: {kin}. Bu eşleştirme kuzularda zayıflık ve kusur riskini artırır.</p>}
        <div className="grid2">
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Yöntem">
            <select value={method} onChange={(e) => setMethod(e.target.value as 'dogal' | 'suni')}>
              <option value="dogal">Doğal aşım</option>
              <option value="suni">Suni tohumlama</option>
            </select>
          </Field>
        </div>
        <p className="hint">Tahmini kuzulama: <b>{formatDate(expectedLambingDate(date))}</b> (147 gün)</p>
        <Field label="Notlar"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

export function PregnancyCheckForm({ breeding, onClose }: { breeding: Breeding; onClose: () => void }) {
  const [date, setDate] = useState(breeding.pregnancyCheckDate ?? todayISO())
  const [result, setResult] = useState<PregnancyResult>(breeding.pregnancyResult === 'beklemede' ? 'gebe' : breeding.pregnancyResult)

  async function save(e: FormEvent) {
    e.preventDefault()
    await db.breedings.update(breeding.id, touched({ pregnancyCheckDate: date, pregnancyResult: result }))
    onClose()
  }

  return (
    <Sheet title="Gebelik kontrolü" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Kontrol tarihi"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <Field label="Sonuç">
          <select value={result} onChange={(e) => setResult(e.target.value as PregnancyResult)}>
            <option value="gebe">Gebe</option>
            <option value="bos">Boş</option>
            <option value="beklemede">Belirsiz / tekrar bakılacak</option>
          </select>
        </Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

interface LambRow { tag: string; sex: Sex; weight: string; dead: boolean }

export function LambingForm({ breeding, onClose }: { breeding: Breeding; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [lambs, setLambs] = useState<LambRow[]>([{ tag: '', sex: 'disi', weight: '', dead: false }])
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  const setLamb = (i: number, patch: Partial<LambRow>) => setLambs((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)))

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    const mother = await db.animals.get(breeding.eweId)
    const rows = lambs.map((l, i) => ({ ...l, tag: l.tag.trim().toUpperCase() || `${mother?.tag ?? 'KUZU'}-${date.replaceAll('-', '')}-${i + 1}` }))
    for (const r of rows) {
      if (await db.animals.where('tag').equals(r.tag).first()) {
        setError(`${r.tag} küpe numarası zaten kayıtlı.`)
        return
      }
    }
    await db.transaction('rw', db.animals, db.breedings, async () => {
      for (const r of rows) {
        await db.animals.add(stamp<Animal>({
          tag: r.tag, sex: r.sex, birthDate: date, motherId: breeding.eweId, fatherId: breeding.ramId,
          breed: mother?.breed, birthWeight: numOrUndef(r.weight), status: r.dead ? 'oldu' : 'aktif',
          notes: r.dead ? 'Ölü doğdu' : undefined,
        }))
      }
      await db.breedings.update(breeding.id, touched({
        lambingDate: date, lambCount: rows.length, pregnancyResult: 'gebe' as const,
        notes: [breeding.notes, strOrUndef(notes)].filter(Boolean).join('\n') || undefined,
      }))
    })
    onClose()
  }

  return (
    <Sheet title="Kuzulama kaydı" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Doğum tarihi"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        {lambs.map((l, i) => (
          <fieldset key={i} className="lamb">
            <legend>{i + 1}. kuzu</legend>
            <div className="grid2">
              <Field label="Küpe no" hint="Boşsa geçici numara verilir"><input value={l.tag} onChange={(e) => setLamb(i, { tag: e.target.value })} /></Field>
              <Field label="Cinsiyet">
                <select value={l.sex} onChange={(e) => setLamb(i, { sex: e.target.value as Sex })}>
                  <option value="disi">Dişi</option>
                  <option value="erkek">Erkek</option>
                </select>
              </Field>
            </div>
            <div className="grid2">
              <Field label="Doğum ağırlığı (kg)"><input inputMode="decimal" value={l.weight} onChange={(e) => setLamb(i, { weight: e.target.value })} /></Field>
              <label className="check"><input type="checkbox" checked={l.dead} onChange={(e) => setLamb(i, { dead: e.target.checked })} /> Ölü doğdu</label>
            </div>
          </fieldset>
        ))}
        <div className="actions">
          {lambs.length > 1 && <button type="button" className="btn ghost small" onClick={() => setLambs((ls) => ls.slice(0, -1))}>− Kuzu çıkar</button>}
          <button type="button" className="btn ghost small" onClick={() => setLambs((ls) => [...ls, { tag: '', sex: 'disi', weight: '', dead: false }])}>+ Kuzu ekle</button>
        </div>
        <Field label="Doğum notu"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Güç doğum, müdahale, ağız sütü..." /></Field>
        {error && <p className="danger">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
