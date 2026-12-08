import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'

export function GroupName({ id, empty = 'Tüm sürü' }: { id?: string; empty?: string }) {
  const g = useLiveQuery(() => (id ? db.groups.get(id) : undefined), [id])
  return <>{id ? (g?.name ?? '…') : empty}</>
}

export function GroupSelect({ value, onChange, empty = 'Tüm sürü' }: { value?: string; onChange: (id: string) => void; empty?: string }) {
  const groups = useLiveQuery(() => db.groups.orderBy('name').toArray()) ?? []
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
    </select>
  )
}
