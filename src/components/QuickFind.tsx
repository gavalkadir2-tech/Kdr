import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { db } from '../lib/db'
import { findByTag } from '../lib/find'
import { ScanButton } from './scan'
import { animalLabel } from './ui'

/** Küpe no (veya son haneleri) yazılıp Enter'a basılınca / okutulunca hayvan kartını açar. RFID okuyucular klavye gibi yazar, onlarla da çalışır. */
export function QuickFind() {
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const animals = useLiveQuery(() => db.animals.toArray()) ?? []
  const hits = q.trim() ? findByTag(animals, q).slice(0, 6) : []

  function go(query: string) {
    const r = findByTag(animals, query)
    if (r.length === 1) {
      setQ('')
      nav(`/hayvanlar/${r[0].id}`)
    } else setQ(query)
  }

  return (
    <form className="quickfind" onSubmit={(e: FormEvent) => { e.preventDefault(); go(q) }}>
      <div className="toolbar">
        <input type="search" inputMode="search" placeholder="🔎 Küpe no veya son haneleri" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="go" />
        <ScanButton onResult={go} />
      </div>
      {hits.length > 0 && (
        <ul className="list card hits">
          {hits.map((a) => (
            <li key={a.id}><button type="button" className="row link full" onClick={() => { setQ(''); nav(`/hayvanlar/${a.id}`) }}>{animalLabel(a)}{a.status !== 'aktif' ? ' (sürüde değil)' : ''}</button></li>
          ))}
        </ul>
      )}
      {q.trim() && hits.length === 0 && <p className="hint">Bulunamadı.</p>}
    </form>
  )
}
