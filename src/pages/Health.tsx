import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { HEALTH_LABEL, HealthForm } from '../components/HealthForm'
import { AnimalLink, Badge, Empty } from '../components/ui'
import { db } from '../lib/db'
import { activeWithdrawal, formatDate, todayISO } from '../lib/logic'
import type { HealthType } from '../lib/types'

export default function Health() {
  const [open, setOpen] = useState(false)
  const [type, setType] = useState<HealthType | ''>('')
  const data = useLiveQuery(async () => {
    const [events, animals] = await Promise.all([db.health.orderBy('date').reverse().toArray(), db.animals.where('status').equals('aktif').toArray()])
    const today = todayISO()
    const withdrawals = animals
      .map((a) => ({ a, w: activeWithdrawal(events.filter((e) => e.animalId === a.id), today) }))
      .filter((x) => x.w.milkUntil || x.w.meatUntil)
    return { events, withdrawals }
  })
  const events = (data?.events ?? []).filter((e) => !type || e.type === type)

  return (
    <div className="stack">
      <div className="toolbar">
        <select value={type} onChange={(e) => setType(e.target.value as HealthType | '')}>
          <option value="">Tüm kayıtlar</option>
          {Object.entries(HEALTH_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button type="button" className="btn" onClick={() => setOpen(true)}>+ Kayıt / toplu aşı</button>
      </div>

      <section className="card">
        <h2>Bekleme süresindeki hayvanlar</h2>
        <p className="hint">Bu hayvanların sütü ve/veya eti belirtilen tarihe kadar satışa sunulmamalı.</p>
        {!data?.withdrawals.length ? <Empty>Şu an bekleme süresinde hayvan yok.</Empty> : (
          <ul className="list">
            {data.withdrawals.map(({ a, w }) => (
              <li key={a.id} className="row">
                <div className="row-main"><AnimalLink id={a.id} /></div>
                <div className="row-side">
                  {w.milkUntil && <Badge tone="amber">Süt {formatDate(w.milkUntil)}</Badge>}
                  {w.meatUntil && <Badge tone="red">Et {formatDate(w.meatUntil)}</Badge>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card">
        <h2>Geçmiş ({events.length})</h2>
        {events.length === 0 ? <Empty>Henüz sağlık kaydı yok.</Empty> : (
          <ul className="list">
            {events.slice(0, 300).map((h) => (
              <li key={h.id} className="row">
                <div className="row-main">
                  <span><AnimalLink id={h.animalId} /> · {h.product ?? HEALTH_LABEL[h.type]}</span>
                  <small>{[formatDate(h.date), HEALTH_LABEL[h.type], h.dose, h.nextDueDate && `Tekrar ${formatDate(h.nextDueDate)}`].filter(Boolean).join(' · ')}</small>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && <HealthForm onClose={() => setOpen(false)} />}
    </div>
  )
}
