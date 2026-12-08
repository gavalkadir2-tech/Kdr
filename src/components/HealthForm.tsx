import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db, moveStock, stamp } from '../lib/db'
import { addDays, todayISO } from '../lib/logic'
import type { HealthEvent, HealthType } from '../lib/types'
import { VoiceButton } from './scan'
import { animalLabel, Field, numOrUndef, Sheet, strOrUndef } from './ui'

export const HEALTH_LABEL: Record<HealthType, string> = { asi: 'Aşı', ilac: 'İlaç', veteriner: 'Veteriner ziyareti', tedavi: 'Tedavi' }

/** Sık kullanılan uygulamalar: tekrar aralığı önerisi. Bekleme süreleri ürün prospektüsünden girilmelidir. */
const PRESETS: { product: string; type: HealthType; repeatDays?: number }[] = [
  { product: 'Şap aşısı', type: 'asi', repeatDays: 180 },
  { product: 'Koyun-keçi çiçeği aşısı', type: 'asi', repeatDays: 365 },
  { product: 'Enterotoksemi aşısı', type: 'asi', repeatDays: 180 },
  { product: 'Brusella (Rev-1) aşısı', type: 'asi' },
  { product: 'Mavi dil aşısı', type: 'asi', repeatDays: 365 },
  { product: 'İç parazit ilacı', type: 'ilac', repeatDays: 90 },
  { product: 'Dış parazit ilacı', type: 'ilac', repeatDays: 90 },
]

export function HealthForm({ animalId, preselected, onClose }: { animalId?: string; preselected?: string[]; onClose: () => void }) {
  const animals = useLiveQuery(() => db.animals.where('status').equals('aktif').sortBy('tag')) ?? []
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray()) ?? []
  const meds = useLiveQuery(() => db.stock.where('category').equals('ilac').toArray()) ?? []
  const [selected, setSelected] = useState<string[]>(animalId ? [animalId] : (preselected ?? []))
  const [filter, setFilter] = useState('')
  const [type, setType] = useState<HealthType>('asi')
  const [date, setDate] = useState(todayISO())
  const [product, setProduct] = useState('')
  const [dose, setDose] = useState('')
  const [vet, setVet] = useState('')
  const [notes, setNotes] = useState('')
  const [milk, setMilk] = useState('')
  const [meat, setMeat] = useState('')
  const [repeat, setRepeat] = useState('')
  const [stockItemId, setStockItemId] = useState('')
  const [qty, setQty] = useState('')
  const [error, setError] = useState('')

  function pickPreset(name: string) {
    setProduct(name)
    const p = PRESETS.find((x) => x.product === name)
    if (p) {
      setType(p.type)
      setRepeat(p.repeatDays?.toString() ?? '')
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    if (selected.length === 0) {
      setError('En az bir hayvan seçin.')
      return
    }
    const repeatDays = numOrUndef(repeat)
    const qtyEach = numOrUndef(qty)
    const events = selected.map((id) =>
      stamp<HealthEvent>({
        animalId: id, type, date, product: strOrUndef(product), dose: strOrUndef(dose), vet: strOrUndef(vet),
        notes: strOrUndef(notes), milkWithdrawalDays: numOrUndef(milk), meatWithdrawalDays: numOrUndef(meat),
        nextDueDate: repeatDays ? addDays(date, repeatDays) : undefined,
        stockItemId: strOrUndef(stockItemId), quantityUsed: qtyEach,
      }),
    )
    await db.health.bulkAdd(events)
    if (stockItemId && qtyEach) {
      await moveStock(stockItemId, -qtyEach * selected.length, date, `${product || HEALTH_LABEL[type]} · ${selected.length} hayvan`)
    }
    onClose()
  }

  const needle = filter.trim().toLocaleLowerCase('tr')
  const visible = animals.filter((a) => !needle || animalLabel(a).toLocaleLowerCase('tr').includes(needle))
  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))

  return (
    <Sheet title="Sağlık kaydı ekle" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        {!animalId && (
          <Field label={`Hayvanlar (${selected.length} seçili)`} hint="Toplu aşı için birden çok hayvan seçebilirsiniz.">
            <div className="toolbar">
              <input type="search" placeholder="Ara" value={filter} onChange={(e) => setFilter(e.target.value)} />
              <button type="button" className="btn ghost small" onClick={() => setSelected(visible.map((a) => a.id))}>Tümü</button>
              <button type="button" className="btn ghost small" onClick={() => setSelected([])}>Temizle</button>
              {groups.length > 0 && (
                <select className="w-auto" value="" onChange={(e) => { const g = e.target.value; if (g) setSelected((s) => [...new Set([...s, ...animals.filter((a) => a.groupId === g).map((a) => a.id)])]) }}>
                  <option value="">+ Grup ekle</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              )}
            </div>
            <div className="checklist">
              {visible.map((a) => (
                <label key={a.id} className="check">
                  <input type="checkbox" checked={selected.includes(a.id)} onChange={() => toggle(a.id)} />
                  {animalLabel(a)}
                </label>
              ))}
            </div>
          </Field>
        )}
        <div className="grid2">
          <Field label="Tür">
            <select value={type} onChange={(e) => setType(e.target.value as HealthType)}>
              {Object.entries(HEALTH_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        </div>
        <Field label="Aşı / ilaç adı">
          <input list="presets" value={product} onChange={(e) => pickPreset(e.target.value)} />
          <datalist id="presets">{PRESETS.map((p) => <option key={p.product} value={p.product} />)}</datalist>
        </Field>
        <div className="grid2">
          <Field label="Doz"><input value={dose} onChange={(e) => setDose(e.target.value)} placeholder="ör. 2 ml" /></Field>
          <Field label="Veteriner"><input value={vet} onChange={(e) => setVet(e.target.value)} /></Field>
        </div>
        <div className="grid2">
          <Field label="Süt bekleme (gün)"><input inputMode="numeric" value={milk} onChange={(e) => setMilk(e.target.value)} /></Field>
          <Field label="Et bekleme (gün)"><input inputMode="numeric" value={meat} onChange={(e) => setMeat(e.target.value)} /></Field>
        </div>
        <p className="hint">Yasal bekleme sürelerini ilacın prospektüsünden veya veterinerinizden alın.</p>
        <Field label="Tekrar (kaç gün sonra)" hint={numOrUndef(repeat) ? `Hatırlatma: ${addDays(date, numOrUndef(repeat)!)}` : 'Boş bırakılırsa hatırlatma kurulmaz.'}>
          <input inputMode="numeric" value={repeat} onChange={(e) => setRepeat(e.target.value)} />
        </Field>
        {meds.length > 0 && (
          <div className="grid2">
            <Field label="Stoktan düş">
              <select value={stockItemId} onChange={(e) => setStockItemId(e.target.value)}>
                <option value="">Düşme</option>
                {meds.map((m) => <option key={m.id} value={m.id}>{m.name} ({m.quantity} {m.unit})</option>)}
              </select>
            </Field>
            <Field label="Hayvan başı miktar"><input inputMode="decimal" value={qty} onChange={(e) => setQty(e.target.value)} disabled={!stockItemId} /></Field>
          </div>
        )}
        <Field label="Notlar"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <VoiceButton onText={(t) => setNotes((n) => (n ? n + ' ' : '') + t)} />
        {error && <p className="danger">{error}</p>}
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
