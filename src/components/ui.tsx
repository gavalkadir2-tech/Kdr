import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { db } from '../lib/db'
import type { Animal, Sex } from '../lib/types'

export function animalLabel(a?: Animal): string {
  if (!a) return '-'
  return a.name ? `${a.tag} · ${a.name}` : a.tag
}

export function AnimalLink({ id }: { id?: string }) {
  const a = useLiveQuery(() => (id ? db.animals.get(id) : undefined), [id])
  if (!id) return <span>-</span>
  return <Link to={`/hayvanlar/${id}`}>{animalLabel(a)}</Link>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  )
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Kapat">✕</button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>
}

export function Badge({ tone = 'gray', children }: { tone?: 'gray' | 'green' | 'red' | 'amber' | 'blue'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

/** Aktif hayvanlardan seçim kutusu; cinsiyet filtresi opsiyonel. */
export function AnimalSelect({
  value, onChange, sex, required, placeholder = 'Seçin', excludeId,
}: {
  value?: string
  onChange: (id: string) => void
  sex?: Sex
  required?: boolean
  placeholder?: string
  excludeId?: string
}) {
  const animals = useLiveQuery(
    () => db.animals.where('status').equals('aktif').sortBy('tag'),
    [],
  ) ?? []
  const list = animals.filter((a) => (!sex || a.sex === sex) && a.id !== excludeId)
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required}>
      <option value="">{placeholder}</option>
      {list.map((a) => (
        <option key={a.id} value={a.id}>{animalLabel(a)}</option>
      ))}
    </select>
  )
}

export const SEX_LABEL: Record<Sex, string> = { disi: 'Dişi', erkek: 'Erkek' }

export function numOrUndef(v: string): number | undefined {
  if (v.trim() === '') return undefined
  const n = Number(v.replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

export function strOrUndef(v: string): string | undefined {
  const t = v.trim()
  return t === '' ? undefined : t
}
