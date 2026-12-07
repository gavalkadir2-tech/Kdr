import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { BreedingForm } from '../components/BreedingForms'
import { BreedingRow } from '../components/BreedingRow'
import { HEALTH_LABEL, HealthForm } from '../components/HealthForm'
import { AnimalLink, Badge, Empty, Field, numOrUndef, SEX_LABEL, Sheet } from '../components/ui'
import { db, stamp } from '../lib/db'
import { activeWithdrawal, ageText, formatDate, todayISO, withdrawalEnd } from '../lib/logic'
import type { WeightRecord } from '../lib/types'
import { STATUS_LABEL } from './Animals'

export default function AnimalDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [sheet, setSheet] = useState<'health' | 'weight' | 'breeding' | null>(null)
  const animal = useLiveQuery(() => db.animals.get(id), [id])
  const health = useLiveQuery(() => db.health.where('animalId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const weights = useLiveQuery(() => db.weights.where('animalId').equals(id).sortBy('date'), [id]) ?? []
  const breedings = useLiveQuery(() => db.breedings.where('eweId').equals(id).reverse().sortBy('date'), [id]) ?? []
  const offspring = useLiveQuery(
    () => db.animals.filter((a) => a.motherId === id || a.fatherId === id).sortBy('birthDate'),
    [id],
  ) ?? []

  if (animal === undefined) return <Empty>Yükleniyor ya da kayıt bulunamadı.</Empty>

  const w = activeWithdrawal(health)
  const lastWeight = weights.at(-1)

  async function remove() {
    if (!confirm(`${animal!.tag} ve tüm kayıtları (sağlık, ağırlık, üreme) silinsin mi? Satış/ölüm için "Durum" alanını kullanmanız önerilir.`)) return
    await db.transaction('rw', db.animals, db.health, db.weights, db.breedings, async () => {
      await db.health.where('animalId').equals(id).delete()
      await db.weights.where('animalId').equals(id).delete()
      await db.breedings.where('eweId').equals(id).delete()
      await db.animals.delete(id)
    })
    nav('/hayvanlar', { replace: true })
  }

  return (
    <div className="stack">
      <section className="card">
        <div className="row-top">
          <div>
            <h1>{animal.tag}</h1>
            {animal.name && <p className="muted">{animal.name}</p>}
          </div>
          <Link className="btn ghost small" to={`/hayvanlar/${id}/duzenle`}>Düzenle</Link>
        </div>
        <div className="chips">
          <Badge tone={animal.sex === 'disi' ? 'green' : 'blue'}>{SEX_LABEL[animal.sex]}</Badge>
          {animal.status !== 'aktif' && <Badge tone="red">{STATUS_LABEL[animal.status]}</Badge>}
          {w.milkUntil && <Badge tone="amber">Süt bekleme: {formatDate(w.milkUntil)}'e kadar</Badge>}
          {w.meatUntil && <Badge tone="amber">Et bekleme: {formatDate(w.meatUntil)}'e kadar</Badge>}
        </div>
        <dl className="facts">
          <dt>Cins</dt><dd>{animal.breed ?? '-'}</dd>
          <dt>Yaş</dt><dd>{ageText(animal.birthDate)}{animal.birthDate ? ` (${formatDate(animal.birthDate)})` : ''}</dd>
          <dt>Ana</dt><dd><AnimalLink id={animal.motherId} /></dd>
          <dt>Baba</dt><dd><AnimalLink id={animal.fatherId} /></dd>
          <dt>Doğum ağırlığı</dt><dd>{animal.birthWeight ? `${animal.birthWeight} kg` : '-'}</dd>
          <dt>Son ağırlık</dt><dd>{lastWeight ? `${lastWeight.kg} kg (${formatDate(lastWeight.date)})` : '-'}</dd>
        </dl>
        {animal.notes && <p className="notes">{animal.notes}</p>}
      </section>

      <section className="card">
        <div className="row-top"><h2>Sağlık geçmişi</h2><button type="button" className="btn small" onClick={() => setSheet('health')}>+ Ekle</button></div>
        {health.length === 0 ? <Empty>Kayıt yok.</Empty> : (
          <ul className="list">
            {health.map((h) => {
              const we = withdrawalEnd(h)
              return (
                <li key={h.id} className="row block">
                  <div className="row-top">
                    <div className="row-main">
                      <span><b>{h.product ?? HEALTH_LABEL[h.type]}</b> · {formatDate(h.date)}</span>
                      <small>
                        {[HEALTH_LABEL[h.type], h.dose, h.vet && `Vet: ${h.vet}`, we.milkUntil && `Süt: ${formatDate(we.milkUntil)}`,
                          we.meatUntil && `Et: ${formatDate(we.meatUntil)}`, h.nextDueDate && `Tekrar: ${formatDate(h.nextDueDate)}`]
                          .filter(Boolean).join(' · ')}
                      </small>
                      {h.notes && <small>{h.notes}</small>}
                    </div>
                    <button type="button" className="icon-btn" aria-label="Sil" onClick={async () => { if (confirm('Kayıt silinsin mi?')) await db.health.delete(h.id) }}>🗑</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="row-top"><h2>Ağırlık</h2><button type="button" className="btn small" onClick={() => setSheet('weight')}>+ Tartım</button></div>
        {weights.length === 0 ? <Empty>Tartım yok.</Empty> : (
          <ul className="list">
            {[...weights].reverse().map((wr, i, arr) => {
              const prev = arr[i + 1]
              const diff = prev ? wr.kg - prev.kg : undefined
              return (
                <li key={wr.id} className="row">
                  <div className="row-main"><span>{wr.kg} kg</span><small>{formatDate(wr.date)}</small></div>
                  <div className="row-side">
                    {diff !== undefined && <small className={diff < 0 ? 'danger' : ''}>{diff >= 0 ? '+' : ''}{diff.toFixed(1)} kg</small>}
                    <button type="button" className="icon-btn" aria-label="Sil" onClick={() => db.weights.delete(wr.id)}>🗑</button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {animal.sex === 'disi' && (
        <section className="card">
          <div className="row-top"><h2>Üreme</h2><button type="button" className="btn small" onClick={() => setSheet('breeding')}>+ Aşım</button></div>
          {breedings.length === 0 ? <Empty>Üreme kaydı yok.</Empty> : (
            <ul className="list">{breedings.map((b) => <BreedingRow key={b.id} b={b} showEwe={false} />)}</ul>
          )}
        </section>
      )}

      <section className="card">
        <h2>Yavrular ({offspring.length})</h2>
        {offspring.length === 0 ? <Empty>Kayıtlı yavru yok.</Empty> : (
          <ul className="list">
            {offspring.map((o) => (
              <li key={o.id}>
                <Link className="row" to={`/hayvanlar/${o.id}`}>
                  <div className="row-main"><span>{o.tag}</span><small>{formatDate(o.birthDate)} · {ageText(o.birthDate)}</small></div>
                  <div className="row-side"><Badge tone={o.sex === 'disi' ? 'green' : 'blue'}>{SEX_LABEL[o.sex]}</Badge>{o.status !== 'aktif' && <Badge>{STATUS_LABEL[o.status]}</Badge>}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button type="button" className="btn ghost danger" onClick={remove}>Hayvanı sil</button>

      {sheet === 'health' && <HealthForm animalId={id} onClose={() => setSheet(null)} />}
      {sheet === 'breeding' && <BreedingForm eweId={id} onClose={() => setSheet(null)} />}
      {sheet === 'weight' && <WeightForm animalId={id} onClose={() => setSheet(null)} />}
    </div>
  )
}

function WeightForm({ animalId, onClose }: { animalId: string; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [kg, setKg] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault()
    const v = numOrUndef(kg)
    if (!v) return
    await db.weights.add(stamp<WeightRecord>({ animalId, date, kg: v }))
    onClose()
  }
  return (
    <Sheet title="Tartım ekle" onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <div className="grid2">
          <Field label="Tarih"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Ağırlık (kg)"><input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} required autoFocus /></Field>
        </div>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}
