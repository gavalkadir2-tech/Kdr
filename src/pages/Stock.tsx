import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Badge, Empty, Field, numOrUndef, Sheet, strOrUndef } from '../components/ui'
import { db, idsWhere, moveStock, remove, stamp, touched } from '../lib/db'
import { dailyFeedCost, daysOfStock, formatDate, formatMoney, todayISO } from '../lib/logic'
import type { StockCategory, StockItem } from '../lib/types'

const CAT_LABEL: Record<StockCategory, string> = { yem: 'Yem', saman: 'Saman / kaba yem', ilac: 'İlaç / aşı', malzeme: 'Malzeme' }

export default function Stock() {
  const items = useLiveQuery(() => db.stock.orderBy('name').toArray()) ?? []
  const heads = useLiveQuery(() => db.animals.where('status').equals('aktif').count()) ?? 0
  const [edit, setEdit] = useState<StockItem | 'new' | null>(null)
  const [move, setMove] = useState<StockItem | null>(null)
  const cost = dailyFeedCost(items, heads)

  return (
    <div className="stack">
      <section className="tiles">
        <div className="tile"><b>{formatMoney(cost.dailyTotal)}</b><span>Sürünün günlük yem maliyeti</span></div>
        <div className="tile"><b>{heads ? formatMoney(cost.perHead) : '-'}</b><span>Koyun başı / gün ({heads} baş)</span></div>
      </section>
      <div className="toolbar">
        <span className="muted">{items.length} kalem</span>
        <button type="button" className="btn" onClick={() => setEdit('new')}>+ Kalem</button>
      </div>
      {(Object.keys(CAT_LABEL) as StockCategory[]).map((cat) => {
        const list = items.filter((i) => i.category === cat)
        if (!list.length) return null
        return (
          <section key={cat} className="card">
            <h2>{CAT_LABEL[cat]}</h2>
            <ul className="list">
              {list.map((i) => {
                const low = i.quantity <= i.minQuantity
                const days = daysOfStock(i)
                return (
                  <li key={i.id} className="row block">
                    <div className="row-top">
                      <button type="button" className="row-main link" onClick={() => setEdit(i)}>
                        <span><b>{i.name}</b></span>
                        <small>
                          {[i.unitCost !== undefined && `${formatMoney(i.unitCost)}/${i.unit}`,
                            i.dailyUsage && `günde ${i.dailyUsage} ${i.unit}`,
                            days !== undefined && `≈ ${days} gün yeter`].filter(Boolean).join(' · ')}
                        </small>
                      </button>
                      <div className="row-side">
                        <b className={low ? 'danger' : ''}>{i.quantity} {i.unit}</b>
                        {low && <Badge tone="red">Düşük</Badge>}
                      </div>
                    </div>
                    <div className="actions left">
                      <button type="button" className="btn ghost small" onClick={() => setMove(i)}>Giriş / çıkış</button>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {items.length === 0 && <Empty>Henüz stok kalemi yok. Yem, saman, ilaç ve malzemeleri ekleyin.</Empty>}
      {edit && <ItemForm item={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {move && <MoveForm item={move} onClose={() => setMove(null)} />}
    </div>
  )
}

function ItemForm({ item, onClose }: { item?: StockItem; onClose: () => void }) {
  const [name, setName] = useState(item?.name ?? '')
  const [category, setCategory] = useState<StockCategory>(item?.category ?? 'yem')
  const [unit, setUnit] = useState(item?.unit ?? 'kg')
  const [quantity, setQuantity] = useState(item?.quantity.toString() ?? '')
  const [minQuantity, setMin] = useState(item?.minQuantity.toString() ?? '')
  const [unitCost, setCost] = useState(item?.unitCost?.toString() ?? '')
  const [dailyUsage, setDaily] = useState(item?.dailyUsage?.toString() ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    const data = {
      name: name.trim(), category, unit: unit.trim() || 'adet', minQuantity: numOrUndef(minQuantity) ?? 0,
      unitCost: numOrUndef(unitCost), dailyUsage: numOrUndef(dailyUsage), notes: strOrUndef(notes),
    }
    if (item) {
      await db.stock.update(item.id, touched(data))
    } else {
      const created = stamp<StockItem>({ ...data, quantity: 0 })
      await db.stock.add(created)
      const q = numOrUndef(quantity)
      if (q) await moveStock(created.id, q, todayISO(), 'Açılış stoku')
    }
    onClose()
  }

  return (
    <Sheet title={item ? 'Stok kalemini düzenle' : 'Yeni stok kalemi'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Ad *"><input value={name} onChange={(e) => setName(e.target.value)} required placeholder="ör. Arpa, Yonca balyası" /></Field>
        <div className="grid2">
          <Field label="Kategori">
            <select value={category} onChange={(e) => setCategory(e.target.value as StockCategory)}>
              {Object.entries(CAT_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </Field>
          <Field label="Birim"><input list="units" value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
          <datalist id="units">{['kg', 'ton', 'balya', 'çuval', 'ml', 'doz', 'şişe', 'adet'].map((u) => <option key={u} value={u} />)}</datalist>
        </div>
        <div className="grid2">
          {!item && <Field label="Mevcut miktar"><input inputMode="decimal" value={quantity} onChange={(e) => setQuantity(e.target.value)} /></Field>}
          <Field label="Uyarı alt sınırı"><input inputMode="decimal" value={minQuantity} onChange={(e) => setMin(e.target.value)} /></Field>
        </div>
        <div className="grid2">
          <Field label="Birim fiyat (TL)"><input inputMode="decimal" value={unitCost} onChange={(e) => setCost(e.target.value)} /></Field>
          <Field label="Sürünün günlük tüketimi"><input inputMode="decimal" value={dailyUsage} onChange={(e) => setDaily(e.target.value)} /></Field>
        </div>
        <p className="hint">Yem ve saman için birim fiyat ve günlük tüketim girilirse günlük yem maliyeti hesaplanır.</p>
        <Field label="Notlar"><textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="actions">
          {item && (
            <button type="button" className="btn ghost danger" onClick={async () => {
              if (!confirm(`${item.name} silinsin mi?`)) return
              await remove('stockMoves', await idsWhere('stockMoves', 'itemId', item.id))
              await remove('stock', item.id)
              onClose()
            }}>Sil</button>
          )}
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

function MoveForm({ item, onClose }: { item: StockItem; onClose: () => void }) {
  const [dir, setDir] = useState<'in' | 'out'>('in')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [cost, setCost] = useState('')
  const moves = useLiveQuery(() => db.stockMoves.where('itemId').equals(item.id).reverse().sortBy('date'), [item.id]) ?? []

  async function save(e: FormEvent) {
    e.preventDefault()
    const n = numOrUndef(amount)
    if (!n) return
    await moveStock(item.id, dir === 'in' ? n : -n, date, strOrUndef(note), dir === 'in' ? numOrUndef(cost) : undefined)
    onClose()
  }

  return (
    <Sheet title={`${item.name} · ${item.quantity} ${item.unit}`} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="chips">
          <button type="button" className={dir === 'in' ? 'chip on' : 'chip'} onClick={() => setDir('in')}>Giriş (alım)</button>
          <button type="button" className={dir === 'out' ? 'chip on' : 'chip'} onClick={() => setDir('out')}>Çıkış (kullanım)</button>
        </div>
        <div className="grid2">
          <Field label={`Miktar (${item.unit})`}><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></Field>
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        </div>
        {dir === 'in' && (
          <Field label="Toplam tutar (TL)" hint="Girilirse gider olarak finansa işlenir ve birim fiyat güncellenir.">
            <input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
          </Field>
        )}
        <Field label="Not"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tedarikçi, fatura no..." /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
      {moves.length > 0 && (
        <>
          <h3>Son hareketler</h3>
          <ul className="list">
            {moves.slice(0, 20).map((m) => (
              <li key={m.id} className="row">
                <div className="row-main"><span>{formatDate(m.date)}</span>{m.note && <small>{m.note}</small>}</div>
                <b className={m.delta < 0 ? 'danger' : ''}>{m.delta > 0 ? '+' : ''}{m.delta} {item.unit}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  )
}
