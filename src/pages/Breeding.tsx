import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { BreedingForm } from '../components/BreedingForms'
import { BreedingRow } from '../components/BreedingRow'
import { AnimalLink, Empty } from '../components/ui'
import { db } from '../lib/db'
import { expectedLambingDate, formatDate, todayISO } from '../lib/logic'
import type { Breeding as B } from '../lib/types'

const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

export default function Breeding() {
  const [tab, setTab] = useState<'takvim' | 'acik' | 'hepsi'>('takvim')
  const [open, setOpen] = useState(false)
  const all = useLiveQuery(() => db.breedings.orderBy('date').reverse().toArray()) ?? []
  const year = Number(todayISO().slice(0, 4))
  const [calYear, setCalYear] = useState(year)

  // Kuzulama takvimi: doğurmuşlar gerçek tarihle, bekleyenler tahmini tarihle.
  const calendar = new Map<number, { b: B; date: string; actual: boolean }[]>()
  for (const b of all) {
    if (b.pregnancyResult === 'bos' && !b.lambingDate) continue
    const date = b.lambingDate ?? expectedLambingDate(b.date)
    if (Number(date.slice(0, 4)) !== calYear) continue
    const m = Number(date.slice(5, 7)) - 1
    calendar.set(m, [...(calendar.get(m) ?? []), { b, date, actual: !!b.lambingDate }])
  }
  const openList = all.filter((b) => !b.lambingDate && b.pregnancyResult !== 'bos')

  return (
    <div className="stack">
      <div className="toolbar">
        <div className="chips">
          <button type="button" className={tab === 'takvim' ? 'chip on' : 'chip'} onClick={() => setTab('takvim')}>Kuzulama takvimi</button>
          <button type="button" className={tab === 'acik' ? 'chip on' : 'chip'} onClick={() => setTab('acik')}>Açık ({openList.length})</button>
          <button type="button" className={tab === 'hepsi' ? 'chip on' : 'chip'} onClick={() => setTab('hepsi')}>Tümü</button>
        </div>
        <button type="button" className="btn" onClick={() => setOpen(true)}>+ Aşım</button>
      </div>

      {tab === 'takvim' && (
        <section className="card">
          <div className="row-top">
            <button type="button" className="icon-btn" onClick={() => setCalYear((y) => y - 1)} aria-label="Önceki yıl">‹</button>
            <h2>{calYear} kuzulama takvimi</h2>
            <button type="button" className="icon-btn" onClick={() => setCalYear((y) => y + 1)} aria-label="Sonraki yıl">›</button>
          </div>
          <p className="hint">Tahmini tarihler aşımdan 147 gün sonrasıdır; doğuranlar gerçek tarihle gösterilir.</p>
          <div className="months">
            {MONTHS.map((name, m) => {
              const items = (calendar.get(m) ?? []).sort((a, b) => a.date.localeCompare(b.date))
              const lambs = items.reduce((s, x) => s + (x.b.lambCount ?? 0), 0)
              return (
                <div key={m} className={items.length ? 'month has' : 'month'}>
                  <div className="month-head">
                    <b>{name}</b>
                    <small>{items.length ? `${items.length} koyun${lambs ? ` · ${lambs} kuzu` : ''}` : '-'}</small>
                  </div>
                  {items.length > 0 && (
                    <ul>
                      {items.map(({ b, date, actual }) => (
                        <li key={b.id}>
                          <span className={actual ? '' : 'muted'}>{formatDate(date).slice(0, 5)}</span> <AnimalLink id={b.eweId} />
                          {actual ? ` ✓ ${b.lambCount ?? 0} kuzu` : b.pregnancyResult === 'gebe' ? ' (gebe)' : ' (kontrol bekliyor)'}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {tab !== 'takvim' && (
        <section className="card">
          {(tab === 'acik' ? openList : all).length === 0 ? <Empty>Kayıt yok.</Empty> : (
            <ul className="list">{(tab === 'acik' ? openList : all).map((b) => <BreedingRow key={b.id} b={b} />)}</ul>
          )}
        </section>
      )}
      {open && <BreedingForm onClose={() => setOpen(false)} />}
    </div>
  )
}
