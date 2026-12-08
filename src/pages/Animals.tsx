import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ScanButton } from '../components/scan'
import { Badge, Empty, SEX_LABEL } from '../components/ui'
import { db } from '../lib/db'
import { findByTag } from '../lib/find'
import { ageText } from '../lib/logic'
import type { AnimalStatus, Sex } from '../lib/types'

export const STATUS_LABEL: Record<AnimalStatus, string> = { aktif: 'Aktif', satildi: 'Satıldı', oldu: 'Öldü' }

export default function Animals() {
  const [q, setQ] = useState('')
  const [sex, setSex] = useState<Sex | ''>('')
  const [status, setStatus] = useState<AnimalStatus | 'hepsi'>('aktif')
  const [group, setGroup] = useState('')
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray()) ?? []
  const gMap = new Map(groups.map((g) => [g.id, g]))
  const animals = useLiveQuery(() => db.animals.orderBy('tag').toArray()) ?? []
  const needle = q.trim().toLocaleLowerCase('tr')
  const tagHits = needle ? new Set(findByTag(animals, q).map((a) => a.id)) : undefined
  const list = animals.filter(
    (a) =>
      (status === 'hepsi' || a.status === status) &&
      (!sex || a.sex === sex) &&
      (!group || (group === '-' ? !a.groupId : a.groupId === group)) &&
      (!needle || tagHits!.has(a.id) || [a.name, a.breed].some((v) => v?.toLocaleLowerCase('tr').includes(needle))),
  )

  return (
    <div className="stack">
      <div className="toolbar">
        <input type="search" placeholder="Küpe no, ad veya cins ara" value={q} onChange={(e) => setQ(e.target.value)} />
        <ScanButton onResult={setQ} />
        <Link className="btn" to="/hayvanlar/yeni">+ Ekle</Link>
      </div>
      <div className="chips">
        {(['', 'disi', 'erkek'] as const).map((s) => (
          <button key={s} type="button" className={sex === s ? 'chip on' : 'chip'} onClick={() => setSex(s)}>
            {s ? SEX_LABEL[s] : 'Tümü'}
          </button>
        ))}
        <select value={status} onChange={(e) => setStatus(e.target.value as AnimalStatus | 'hepsi')}>
          <option value="aktif">Aktif</option>
          <option value="satildi">Satılan</option>
          <option value="oldu">Ölen</option>
          <option value="hepsi">Hepsi</option>
        </select>
        {groups.length > 0 && (
          <select value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">Tüm gruplar</option>
            <option value="-">Grupsuz</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        )}
      </div>
      <div className="toolbar"><p className="muted">{list.length} hayvan</p><Link className="btn ghost small" to="/ice-aktar">📥 Excel'den yükle</Link></div>
      {list.length === 0 ? (
        <Empty>Kayıt bulunamadı.</Empty>
      ) : (
        <ul className="list card">
          {list.map((a) => (
            <li key={a.id}>
              <Link className="row" to={`/hayvanlar/${a.id}`}>
                <div className="row-main">
                  <span><b>{a.tag}</b>{a.name ? ` · ${a.name}` : ''}</span>
                  <small>{[a.breed, ageText(a.birthDate)].filter(Boolean).join(' · ')}</small>
                </div>
                <div className="row-side">
                  <Badge tone={a.sex === 'disi' ? 'green' : 'blue'}>{SEX_LABEL[a.sex]}</Badge>
                  {a.groupId && gMap.get(a.groupId) && <span className="gtag" style={{ borderColor: gMap.get(a.groupId)!.color }}>{gMap.get(a.groupId)!.name}</span>}
                  {a.status !== 'aktif' && <Badge>{STATUS_LABEL[a.status]}</Badge>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
