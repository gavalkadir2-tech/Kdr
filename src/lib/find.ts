import type { Animal } from './types'

export function normTag(s: string): string {
  return s.toLocaleUpperCase('tr').replace(/[\s.\-_/]/g, '')
}

/**
 * Küpe numarasıyla hayvan bulur: önce tam eşleşme, sonra sondan eşleşme
 * (çoban çoğu zaman yalnızca son haneleri okur), en sonda içinde geçen.
 */
export function findByTag(animals: Animal[], query: string): Animal[] {
  const q = normTag(query)
  if (!q) return []
  const exact = animals.filter((a) => normTag(a.tag) === q)
  if (exact.length) return exact
  const suffix = animals.filter((a) => normTag(a.tag).endsWith(q))
  if (suffix.length) return suffix
  return animals.filter((a) => normTag(a.tag).includes(q) || a.name?.toLocaleUpperCase('tr').includes(query.toLocaleUpperCase('tr')))
}
