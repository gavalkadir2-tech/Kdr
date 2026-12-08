import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { AnimalLink, AnimalSelect, Empty, Field, numOrUndef, Sheet } from '../components/ui'
import { db, remove, stamp } from '../lib/db'
import { formatDate, todayISO } from '../lib/logic'
import { eweRecords, flockStats, lambGrowth, milkByAnimal, milkByMonth, nextHeat } from '../lib/performance'
import type { HeatRecord, MilkRecord } from '../lib/types'

const pct = (x?: number) => (x === undefined ? '-' : `%${Math.round(x * 100)}`)
const n1 = (x?: number) => (x === undefined ? '-' : x.toLocaleString('tr-TR', { maximumFractionDigits: 2 }))
const MONTH = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

export default function Performance() {
  const today = todayISO()
  const [year, setYear] = useState(Number(today.slice(0, 4)))
  const [sheet, setSheet] = useState<'milk' | 'heat' | null>(null)
  const d = useLiveQuery(async () => ({
    animals: await db.animals.toArray(),
    breedings: await db.breedings.toArray(),
    weights: await db.weights.toArray(),
    milk: await db.milk.orderBy('date').reverse().toArray(),
    heats: await db.heats.orderBy('date').reverse().toArray(),
  }))
  if (!d) return null
  // Sezon: önceki yılın aşımları + bu yılın doğumları
  const stats = flockStats(d.animals, d.breedings, `${year - 1}-07-01`, `${year}-12-31`)
  const ewes = eweRecords(d.animals, d.breedings, d.weights).slice(0, 30)
  const lambs = d.animals
    .filter((a) => a.status === 'aktif' && a.birthDate && a.birthDate >= `${year - 1}-07-01`)
    .map((a) => lambGrowth(a, d.weights))
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => b.adg - a.adg)
  const months = milkByMonth(d.milk).filter((m) => m.month.startsWith(String(year)))
  const top = milkByAnimal(d.milk.filter((m) => m.date.startsWith(String(year)))).slice(0, 15)
  const maxM = Math.max(1, ...months.map((m) => m.perDay))
  const heatList = d.animals
    .filter((a) => a.sex === 'disi' && a.status === 'aktif')
    .map((a) => ({ a, next: nextHeat(d.heats, d.breedings, a.id, today) }))
    .filter((x) => x.next)
    .sort((x, y) => x.next!.localeCompare(y.next!))

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="chips">
          <button type="button" className="icon-btn" onClick={() => setYear((y) => y - 1)} aria-label="Önceki yıl">‹</button>
          <b>{year} sezonu</b>
          <button type="button" className="icon-btn" onClick={() => setYear((y) => y + 1)} aria-label="Sonraki yıl">›</button>
        </div>
        <div className="chips">
          <button type="button" className="btn small" onClick={() => setSheet('milk')}>+ Süt</button>
          <button type="button" className="btn ghost small" onClick={() => setSheet('heat')}>+ Kızgınlık</button>
        </div>
      </div>

      <section className="tiles">
        <div className="tile"><b>{pct(stats.pregnancyRate)}</b><span>Gebelik oranı ({stats.checked} kontrol)</span></div>
        <div className="tile"><b>{n1(stats.litterSize)}</b><span>Doğum başına kuzu</span></div>
        <div className="tile"><b>{pct(stats.twinRate)}</b><span>İkiz ve üzeri doğum</span></div>
        <div className="tile"><b>{pct(stats.survival)}</b><span>Kuzu yaşama oranı</span></div>
        <div className="tile"><b>{stats.lambs}</b><span>Kuzu ({stats.lambings} doğum)</span></div>
        <div className="tile"><b>{stats.avgBirthWeight ? `${n1(stats.avgBirthWeight)} kg` : '-'}</b><span>Ort. doğum ağırlığı</span></div>
      </section>

      <section className="card">
        <h2>Kuzu büyümesi</h2>
        <p className="hint">Doğum ağırlığından son tartıma günlük canlı ağırlık artışı. Toplu tartım ekranıyla düzenli tartın.</p>
        {lambs.length === 0 ? <Empty>Doğum ağırlığı ve tartımı olan kuzu yok.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Kuzu</th><th>Yaş (gün)</th><th>Son kg</th><th>Günlük artış (g)</th><th>90 gün düz. (kg)</th></tr></thead>
            <tbody>{lambs.map((g) => (
              <tr key={g.lamb.id}><td><AnimalLink id={g.lamb.id} /></td><td className="num">{g.ageDays}</td><td className="num">{n1(g.lastKg)}</td>
                <td className={`num ${g.adg < 150 ? 'danger' : ''}`}>{Math.round(g.adg)}</td><td className="num">{n1(g.adjusted90)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>Koyun sıralaması (damızlık seçimi)</h2>
        {ewes.length === 0 ? <Empty>Kuzulama kaydı olan koyun yok.</Empty> : (
          <div className="table-wrap"><table>
            <thead><tr><th>Koyun</th><th>Doğum</th><th>Kuzu</th><th>Doğum başı</th><th>Kuzularının artışı (g/gün)</th><th>Son doğum</th></tr></thead>
            <tbody>{ewes.map((r) => (
              <tr key={r.ewe.id}><td><AnimalLink id={r.ewe.id} /></td><td className="num">{r.lambings}</td><td className="num">{r.lambs}</td>
                <td className="num">{n1(r.litterSize)}</td><td className="num">{r.weanedAdg ? Math.round(r.weanedAdg) : '-'}</td><td>{formatDate(r.lastLambing)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>

      <section className="card">
        <h2>Süt verimi</h2>
        {months.length > 0 && (
          <div className="bars">
            {months.map((m) => (
              <div key={m.month} className="bar-col" title={`${m.month}: günlük ort. ${n1(m.perDay)} L, toplam ${n1(m.liters)} L`}>
                <div className="bar-pair"><span className="bar inc wide" style={{ height: `${(m.perDay / maxM) * 100}%` }} /></div>
                <small>{MONTH[Number(m.month.slice(5)) - 1]}</small>
              </div>
            ))}
          </div>
        )}
        {months.length > 0 && <p className="hint">Sürünün günlük ortalama sütü (L). Toplam {n1(months.reduce((s, m) => s + m.liters, 0))} L.</p>}
        {top.length > 0 && (
          <>
            <h3>En verimli koyunlar (ölçüm ortalaması)</h3>
            <ul className="list">{top.map((t) => (
              <li key={t.animalId} className="row"><AnimalLink id={t.animalId} /><span>{n1(t.avg)} L/gün · {t.tests} ölçüm</span></li>
            ))}</ul>
          </>
        )}
        {d.milk.length === 0 && <Empty>Süt kaydı yok. Günlük sürü toplamını ya da tek tek koyun ölçümlerini girin.</Empty>}
        {d.milk.length > 0 && (
          <details>
            <summary>Son kayıtlar</summary>
            <ul className="list">{d.milk.slice(0, 30).map((m) => (
              <li key={m.id} className="row">
                <span>{formatDate(m.date)} · {m.animalId ? <AnimalLink id={m.animalId} /> : 'Sürü toplamı'}{m.session && m.session !== 'gun' ? ` · ${m.session}` : ''}</span>
                <div className="row-side"><b>{n1(m.liters)} L</b></div>
                <button type="button" className="icon-btn" aria-label="Sil" onClick={() => remove('milk', m.id)}>🗑</button>
              </li>
            ))}</ul>
          </details>
        )}
      </section>

      <section className="card">
        <h2>Kızgınlık takibi</h2>
        <p className="hint">Görülen kızgınlıktan 17 gün sonra tekrar beklenir (arada aşım yoksa).</p>
        {heatList.length === 0 ? <Empty>Bekleyen kızgınlık yok.</Empty> : (
          <ul className="list">{heatList.map(({ a, next }) => (
            <li key={a.id} className="row"><AnimalLink id={a.id} /><span className={next === today ? 'warn' : ''}>{next === today ? 'Bugün' : formatDate(next)}</span></li>
          ))}</ul>
        )}
      </section>

      {sheet === 'milk' && <MilkForm onClose={() => setSheet(null)} />}
      {sheet === 'heat' && <HeatForm onClose={() => setSheet(null)} />}
    </div>
  )
}

function MilkForm({ onClose }: { onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [animalId, setAnimalId] = useState('')
  const [session, setSession] = useState<'gun' | 'sabah' | 'aksam'>('gun')
  const [liters, setLiters] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    const l = numOrUndef(liters)
    if (!l) return
    await db.milk.add(stamp<MilkRecord>({ date, liters: l, animalId: animalId || undefined, session }))
    setLiters('')
    if (!animalId) onClose()
  }
  return (
    <Sheet title="Süt kaydı" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Hayvan" hint="Boş bırakılırsa sürünün toplam sütü olarak kaydedilir."><AnimalSelect sex="disi" value={animalId} onChange={setAnimalId} placeholder="Sürü toplamı" /></Field>
        <div className="grid2">
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Sağım">
            <select value={session} onChange={(e) => setSession(e.target.value as 'gun' | 'sabah' | 'aksam')}>
              <option value="gun">Günlük toplam</option><option value="sabah">Sabah</option><option value="aksam">Akşam</option>
            </select>
          </Field>
        </div>
        <Field label="Litre"><input inputMode="decimal" value={liters} onChange={(e) => setLiters(e.target.value)} required autoFocus /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Kapat</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

export function HeatForm({ eweId, onClose }: { eweId?: string; onClose: () => void }) {
  const [ewe, setEwe] = useState(eweId ?? '')
  const [date, setDate] = useState(todayISO())
  return (
    <Sheet title="Kızgınlık gözlemi" onClose={onClose}>
      <form className="stack" onSubmit={async (e) => { e.preventDefault(); await db.heats.add(stamp<HeatRecord>({ eweId: ewe, date })); onClose() }}>
        {!eweId && <Field label="Koyun *"><AnimalSelect sex="disi" value={ewe} onChange={setEwe} required /></Field>}
        <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
