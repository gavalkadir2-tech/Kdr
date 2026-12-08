import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { HealthForm } from '../components/HealthForm'
import { animalLabel, Empty, Field, Sheet, strOrUndef } from '../components/ui'
import { db, remove, stamp, touched } from '../lib/db'
import type { Group } from '../lib/types'

const COLORS = ['#3f6b2f', '#1d4f91', '#a15c00', '#b3261e', '#6a3d9a', '#2b7a78', '#555']
const SUGGEST = ['Gebeler', 'Sağmallar', 'Kuzular', 'Toklular', 'Koçlar', 'Kısırlar', 'Satılacaklar']

export default function Groups() {
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray()) ?? []
  const animals = useLiveQuery(() => db.animals.where('status').equals('aktif').sortBy('tag')) ?? []
  const [edit, setEdit] = useState<Group | 'new' | null>(null)
  const [assign, setAssign] = useState<Group | null>(null)
  const [health, setHealth] = useState<string[] | null>(null)
  const count = (id?: string) => animals.filter((a) => (a.groupId ?? '') === (id ?? '')).length

  return (
    <div className="stack">
      <div className="toolbar">
        <span className="muted">{groups.length} grup · {count(undefined)} hayvan grupsuz</span>
        <button type="button" className="btn" onClick={() => setEdit('new')}>+ Grup</button>
      </div>
      {groups.length === 0 && <Empty>Sürüyü bölümlere ayırın (gebeler, toklular, koçlar…). Aşı, mera ve tartımı grup olarak yapın.</Empty>}
      {groups.length > 0 && (
        <ul className="list card">
          {groups.map((g) => (
            <li key={g.id} className="row block">
              <div className="row-top">
                <button type="button" className="row-main link" onClick={() => setEdit(g)}>
                  <span><span className="swatch" style={{ background: g.color ?? '#555' }} /> <b>{g.name}</b></span>
                  {g.notes && <small>{g.notes}</small>}
                </button>
                <b>{count(g.id)} baş</b>
              </div>
              <div className="actions left">
                <button type="button" className="btn small" onClick={() => setAssign(g)}>Hayvanları seç</button>
                <button type="button" className="btn ghost small" disabled={!count(g.id)} onClick={() => setHealth(animals.filter((a) => a.groupId === g.id).map((a) => a.id))}>Gruba aşı/ilaç</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {edit && <GroupForm group={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
      {assign && <AssignForm group={assign} onClose={() => setAssign(null)} />}
      {health && <HealthForm preselected={health} onClose={() => setHealth(null)} />}
    </div>
  )
}

function GroupForm({ group, onClose }: { group?: Group; onClose: () => void }) {
  const [name, setName] = useState(group?.name ?? '')
  const [color, setColor] = useState(group?.color ?? COLORS[0])
  const [notes, setNotes] = useState(group?.notes ?? '')
  async function save(e: FormEvent) {
    e.preventDefault()
    const data = { name: name.trim(), color, notes: strOrUndef(notes) }
    if (group) await db.groups.update(group.id, touched(data))
    else await db.groups.add(stamp<Group>(data))
    onClose()
  }
  return (
    <Sheet title={group ? 'Grubu düzenle' : 'Yeni grup'} onClose={onClose}>
      <form className="stack" onSubmit={save}>
        <Field label="Ad *">
          <input list="group-names" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          <datalist id="group-names">{SUGGEST.map((s) => <option key={s} value={s} />)}</datalist>
        </Field>
        <Field label="Renk">
          <div className="chips">{COLORS.map((c) => (
            <button key={c} type="button" aria-label={c} className={`swatch-btn ${color === c ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} />
          ))}</div>
        </Field>
        <Field label="Not"><input value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        <div className="actions">
          {group && <button type="button" className="btn ghost danger" onClick={async () => {
            if (!confirm(`${group.name} grubu silinsin mi? Hayvanlar grupsuz kalır.`)) return
            const ids = (await db.animals.where('groupId').equals(group.id).primaryKeys()) as string[]
            const now = new Date().toISOString()
            await db.animals.bulkUpdate(ids.map((key) => ({ key, changes: { groupId: undefined, updatedAt: now } })))
            await remove('groups', group.id)
            onClose()
          }}>Sil</button>}
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button className="btn">Kaydet</button>
        </div>
      </form>
    </Sheet>
  )
}

function AssignForm({ group, onClose }: { group: Group; onClose: () => void }) {
  const animals = useLiveQuery(() => db.animals.where('status').equals('aktif').sortBy('tag')) ?? []
  const groups = useLiveQuery(() => db.groups.toArray()) ?? []
  const gName = new Map(groups.map((g) => [g.id, g.name]))
  const [sel, setSel] = useState<Set<string> | null>(null)
  const [filter, setFilter] = useState('')
  const [sexF, setSexF] = useState<'' | 'disi' | 'erkek'>('')
  const selected = sel ?? new Set(animals.filter((a) => a.groupId === group.id).map((a) => a.id))
  const needle = filter.trim().toLocaleLowerCase('tr')
  const visible = animals.filter((a) => (!sexF || a.sex === sexF) && (!needle || animalLabel(a).toLocaleLowerCase('tr').includes(needle)))
  const toggle = (id: string) => {
    const n = new Set(selected)
    if (n.has(id)) n.delete(id)
    else n.add(id)
    setSel(n)
  }
  async function save() {
    const now = new Date().toISOString()
    const updates = animals
      .filter((a) => selected.has(a.id) !== (a.groupId === group.id))
      .map((a) => ({ key: a.id, changes: { groupId: selected.has(a.id) ? group.id : undefined, updatedAt: now } }))
    await db.animals.bulkUpdate(updates)
    onClose()
  }
  return (
    <Sheet title={`${group.name}: ${selected.size} hayvan`} onClose={onClose}>
      <div className="stack">
        <div className="toolbar">
          <input type="search" placeholder="Ara" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <select className="w-auto" value={sexF} onChange={(e) => setSexF(e.target.value as '' | 'disi' | 'erkek')}>
            <option value="">Hepsi</option><option value="disi">Dişi</option><option value="erkek">Erkek</option>
          </select>
          <button type="button" className="btn ghost small" onClick={() => setSel(new Set([...selected, ...visible.map((a) => a.id)]))}>Görünenleri seç</button>
        </div>
        <div className="checklist tall">
          {visible.map((a) => (
            <label key={a.id} className="check">
              <input type="checkbox" checked={selected.has(a.id)} onChange={() => toggle(a.id)} />
              {animalLabel(a)}{a.groupId && a.groupId !== group.id ? <small className="muted"> ({gName.get(a.groupId)})</small> : null}
            </label>
          ))}
        </div>
        <p className="hint">Başka gruptaki bir hayvan seçilirse bu gruba taşınır.</p>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Vazgeç</button>
          <button type="button" className="btn" onClick={save}>Kaydet</button>
        </div>
      </div>
    </Sheet>
  )
}
