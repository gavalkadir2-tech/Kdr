import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { AnimalLink, Badge, Empty, Field, numOrUndef, Sheet, strOrUndef } from '../components/ui'
import { db, remove, stamp } from '../lib/db'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES, summarize } from '../lib/finance'
import { addDays, formatDate, formatMoney, todayISO } from '../lib/logic'
import type { Transaction, TxType } from '../lib/types'

type Period = 'bu-ay' | 'bu-yil' | '12-ay' | 'gecen-yil' | 'tumu'
function range(p: Period, today = todayISO()): [string, string] {
  const y = Number(today.slice(0, 4))
  switch (p) {
    case 'bu-ay': return [`${today.slice(0, 7)}-01`, today]
    case 'bu-yil': return [`${y}-01-01`, `${y}-12-31`]
    case '12-ay': return [addDays(today, -365), today]
    case 'gecen-yil': return [`${y - 1}-01-01`, `${y - 1}-12-31`]
    default: return ['0000-01-01', '9999-12-31']
  }
}
const MONTH = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

export default function Finance() {
  const [period, setPeriod] = useState<Period>('bu-yil')
  const [edit, setEdit] = useState<Transaction | TxType | null>(null)
  const txs = useLiveQuery(() => db.transactions.orderBy('date').reverse().toArray()) ?? []
  const heads = useLiveQuery(() => db.animals.where('status').equals('aktif').count()) ?? 0
  const [from, to] = range(period)
  const s = summarize(txs, from, to, heads)
  const list = txs.filter((t) => t.date >= from && t.date <= to)
  const maxMonth = Math.max(1, ...s.byMonth.map((m) => Math.max(m.income, m.expense)))

  return (
    <div className="stack">
      <div className="toolbar">
        <select value={period} onChange={(e) => setPeriod(e.target.value as Period)}>
          <option value="bu-ay">Bu ay</option>
          <option value="bu-yil">Bu yıl</option>
          <option value="12-ay">Son 12 ay</option>
          <option value="gecen-yil">Geçen yıl</option>
          <option value="tumu">Tümü</option>
        </select>
        <div className="chips">
          <button type="button" className="btn small" onClick={() => setEdit('gelir')}>+ Gelir</button>
          <button type="button" className="btn ghost small" onClick={() => setEdit('gider')}>+ Gider</button>
        </div>
      </div>
      <section className="tiles">
        <div className="tile"><b className="pos">{formatMoney(s.income)}</b><span>Gelir</span></div>
        <div className="tile"><b className="danger">{formatMoney(s.expense)}</b><span>Gider</span></div>
        <div className="tile wide"><b className={s.net < 0 ? 'danger' : 'pos'}>{formatMoney(s.net)}</b><span>Net kâr / zarar</span></div>
        <div className="tile"><b>{heads ? formatMoney(s.perHeadCost) : '-'}</b><span>Koyun başı maliyet</span></div>
        <div className="tile"><b className={s.perHeadNet < 0 ? 'danger' : ''}>{heads ? formatMoney(s.perHeadNet) : '-'}</b><span>Koyun başı kâr ({heads} baş)</span></div>
      </section>

      {s.byMonth.length > 0 && (
        <section className="card">
          <h2>Aylık</h2>
          <div className="bars" role="img" aria-label="Aylık gelir ve gider">
            {s.byMonth.map((m) => (
              <div key={m.month} className="bar-col" title={`${m.month}: gelir ${formatMoney(m.income)}, gider ${formatMoney(m.expense)}`}>
                <div className="bar-pair">
                  <span className="bar inc" style={{ height: `${(m.income / maxMonth) * 100}%` }} />
                  <span className="bar exp" style={{ height: `${(m.expense / maxMonth) * 100}%` }} />
                </div>
                <small>{MONTH[Number(m.month.slice(5)) - 1]}</small>
              </div>
            ))}
          </div>
          <p className="hint"><span className="dot inc" /> gelir <span className="dot exp" /> gider</p>
        </section>
      )}

      {s.byCategory.length > 0 && (
        <section className="card">
          <h2>Kategoriler</h2>
          <ul className="list">
            {s.byCategory.map((c) => (
              <li key={c.type + c.category} className="row">
                <div className="row-main"><span>{c.category}</span></div>
                <b className={c.type === 'gider' ? 'danger' : 'pos'}>{c.type === 'gider' ? '−' : '+'}{formatMoney(c.total)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Hareketler ({list.length})</h2>
        {list.length === 0 ? <Empty>Bu dönemde kayıt yok.</Empty> : (
          <ul className="list">
            {list.map((t) => (
              <li key={t.id}>
                <button type="button" className="row link full" onClick={() => setEdit(t)}>
                  <div className="row-main">
                    <span>{t.category}{t.note ? ` · ${t.note}` : ''}</span>
                    <small>{formatDate(t.date)}{t.party ? ` · ${t.party}` : ''}{t.animalId && <> · <AnimalLink id={t.animalId} /></>}</small>
                  </div>
                  <b className={t.type === 'gider' ? 'danger' : 'pos'}>{t.type === 'gider' ? '−' : '+'}{formatMoney(t.amount)}</b>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {edit && <TxForm tx={typeof edit === 'string' ? undefined : edit} type={typeof edit === 'string' ? edit : edit.type} onClose={() => setEdit(null)} />}
    </div>
  )
}

export function TxForm({ tx, type, animalId, onClose }: { tx?: Transaction; type: TxType; animalId?: string; onClose: () => void }) {
  const cats = type === 'gelir' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  const [date, setDate] = useState(tx?.date ?? todayISO())
  const [category, setCategory] = useState(tx?.category ?? cats[0])
  const [amount, setAmount] = useState(tx?.amount.toString() ?? '')
  const [party, setParty] = useState(tx?.party ?? '')
  const [note, setNote] = useState(tx?.note ?? '')

  async function save(e: FormEvent) {
    e.preventDefault()
    const a = numOrUndef(amount)
    if (!a) return
    const data = { date, type, category, amount: a, party: strOrUndef(party), note: strOrUndef(note), animalId: tx?.animalId ?? animalId }
    if (tx) await db.transactions.put({ ...tx, ...data, updatedAt: new Date().toISOString() })
    else await db.transactions.add(stamp<Transaction>(data))
    onClose()
  }

  return (
    <Sheet title={tx ? 'Kaydı düzenle' : type === 'gelir' ? 'Gelir ekle' : 'Gider ekle'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="chips"><Badge tone={type === 'gelir' ? 'green' : 'red'}>{type === 'gelir' ? 'Gelir' : 'Gider'}</Badge></div>
        <div className="grid2">
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Tutar (TL)"><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required autoFocus /></Field>
        </div>
        <Field label="Kategori">
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            {[...new Set([...cats, category])].map((c) => <option key={c}>{c}</option>)}
          </select>
        </Field>
        <Field label={type === 'gelir' ? 'Alıcı' : 'Satıcı / kime'}><input value={party} onChange={(e) => setParty(e.target.value)} /></Field>
        <Field label="Not"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="actions">
          {tx && <button type="button" className="btn ghost danger" onClick={async () => { if (confirm('Kayıt silinsin mi?')) { await remove('transactions', tx.id); onClose() } }}>Sil</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
