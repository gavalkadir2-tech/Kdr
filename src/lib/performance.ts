import { addDays, daysBetween, HEAT_CYCLE_DAYS } from './logic'
import type { Animal, Breeding, HeatRecord, MilkRecord, WeightRecord } from './types'

export { HEAT_CYCLE_DAYS }

export interface FlockStats {
  checked: number
  pregnancyRate?: number // gebe / kontrol edilen
  lambings: number
  lambs: number
  litterSize?: number // doğum başına kuzu
  twinRate?: number // ikiz ve üzeri doğum oranı
  survival?: number // canlı kuzu / tüm kuzu
  avgBirthWeight?: number
}

export function flockStats(animals: Animal[], breedings: Breeding[], from: string, to: string): FlockStats {
  const inRange = breedings.filter((b) => b.date >= from && b.date <= to || (b.lambingDate && b.lambingDate >= from && b.lambingDate <= to))
  const checked = inRange.filter((b) => b.pregnancyResult !== 'beklemede')
  const pregnant = checked.filter((b) => b.pregnancyResult === 'gebe')
  const lambed = inRange.filter((b) => b.lambingDate && b.lambingDate >= from && b.lambingDate <= to)
  const lambs = lambed.reduce((s, b) => s + (b.lambCount ?? 0), 0)
  const born = animals.filter((a) => a.motherId && a.birthDate && a.birthDate >= from && a.birthDate <= to)
  const alive = born.filter((a) => !(a.status === 'oldu'))
  const withW = born.filter((a) => a.birthWeight)
  return {
    checked: checked.length,
    pregnancyRate: checked.length ? pregnant.length / checked.length : undefined,
    lambings: lambed.length,
    lambs,
    litterSize: lambed.length ? lambs / lambed.length : undefined,
    twinRate: lambed.length ? lambed.filter((b) => (b.lambCount ?? 0) >= 2).length / lambed.length : undefined,
    survival: born.length ? alive.length / born.length : undefined,
    avgBirthWeight: withW.length ? withW.reduce((s, a) => s + a.birthWeight!, 0) / withW.length : undefined,
  }
}

export interface EweRecord {
  ewe: Animal
  lambings: number
  lambs: number
  litterSize: number
  weanedAdg?: number // kuzularının ortalama günlük artışı (g)
  lastLambing?: string
}

export function eweRecords(animals: Animal[], breedings: Breeding[], weights: WeightRecord[]): EweRecord[] {
  const adg = lambAdgMap(animals, weights)
  return animals
    .filter((a) => a.sex === 'disi' && a.status === 'aktif')
    .map((ewe) => {
      const done = breedings.filter((b) => b.eweId === ewe.id && b.lambingDate)
      const lambs = done.reduce((s, b) => s + (b.lambCount ?? 0), 0)
      const kids = animals.filter((a) => a.motherId === ewe.id).map((a) => adg.get(a.id)).filter((x): x is number => x !== undefined)
      return {
        ewe,
        lambings: done.length,
        lambs,
        litterSize: done.length ? lambs / done.length : 0,
        weanedAdg: kids.length ? kids.reduce((s, x) => s + x, 0) / kids.length : undefined,
        lastLambing: done.map((b) => b.lambingDate!).sort().at(-1),
      }
    })
    .filter((r) => r.lambings > 0)
    .sort((a, b) => b.litterSize - a.litterSize || (b.weanedAdg ?? 0) - (a.weanedAdg ?? 0))
}

export interface LambGrowth {
  lamb: Animal
  ageDays: number
  lastKg: number
  adg: number // g/gün
  adjusted90?: number // 90 günlük düzeltilmiş ağırlık (kg)
}

/** Doğum ağırlığı ile son tartım arasındaki günlük canlı ağırlık artışı (g/gün). */
export function lambGrowth(lamb: Animal, weights: WeightRecord[]): LambGrowth | undefined {
  if (!lamb.birthDate || lamb.birthWeight === undefined) return undefined
  const ws = weights.filter((w) => w.animalId === lamb.id && w.date > lamb.birthDate!).sort((a, b) => a.date.localeCompare(b.date))
  const last = ws.at(-1)
  if (!last) return undefined
  const days = daysBetween(lamb.birthDate, last.date)
  if (days <= 0) return undefined
  const adg = ((last.kg - lamb.birthWeight) / days) * 1000
  return {
    lamb, ageDays: days, lastKg: last.kg, adg,
    adjusted90: days >= 45 && days <= 135 ? lamb.birthWeight + (adg / 1000) * 90 : undefined,
  }
}

function lambAdgMap(animals: Animal[], weights: WeightRecord[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const a of animals) {
    const g = lambGrowth(a, weights)
    if (g) m.set(a.id, g.adg)
  }
  return m
}

/** Son kızgınlıktan sonraki beklenen kızgınlık (aşım olmadıysa). */
export function nextHeat(heats: HeatRecord[], breedings: Breeding[], eweId: string, today: string): string | undefined {
  const last = heats.filter((h) => h.eweId === eweId).map((h) => h.date).sort().at(-1)
  if (!last) return undefined
  if (breedings.some((b) => b.eweId === eweId && b.date >= last && b.pregnancyResult !== 'bos')) return undefined
  let next = addDays(last, HEAT_CYCLE_DAYS)
  while (next < today) next = addDays(next, HEAT_CYCLE_DAYS)
  return next
}

/** İki hayvan arasındaki akrabalık: ortak ataları (3 kuşağa kadar) ve ilişkiyi açıklar. */
export function relationship(animals: Animal[], aId: string, bId: string): string | undefined {
  const byId = new Map(animals.map((x) => [x.id, x]))
  const ancestors = (id: string): Map<string, number> => {
    const out = new Map<string, number>()
    const walk = (cur: string | undefined, depth: number) => {
      if (!cur || depth > 3) return
      const prev = out.get(cur)
      if (prev !== undefined && prev <= depth) return
      out.set(cur, depth)
      const a = byId.get(cur)
      walk(a?.motherId, depth + 1)
      walk(a?.fatherId, depth + 1)
    }
    walk(id, 0)
    return out
  }
  const A = ancestors(aId)
  const B = ancestors(bId)
  if (A.has(bId)) return gen(A.get(bId)!, 'koç, koyunun', byId.get(bId)?.sex === 'erkek')
  if (B.has(aId)) return gen(B.get(aId)!, 'koyun, koçun', byId.get(aId)?.sex === 'erkek')
  let best: { id: string; da: number; db: number } | undefined
  for (const [id, da] of A) {
    const db = B.get(id)
    if (db !== undefined && (!best || da + db < best.da + best.db)) best = { id, da, db }
  }
  if (!best) return undefined
  const anc = byId.get(best.id)?.tag ?? 'ortak ata'
  if (best.da === 1 && best.db === 1) {
    const a = byId.get(aId)
    const b = byId.get(bId)
    const full = a?.motherId && a.motherId === b?.motherId && a?.fatherId && a.fatherId === b?.fatherId
    return full ? 'Öz kardeşler' : `Üvey kardeşler (ortak ebeveyn ${anc})`
  }
  if ((best.da === 1 && best.db === 2) || (best.da === 2 && best.db === 1)) return `Hala/teyze-yeğen ya da amca/dayı-yeğen ilişkisi (ortak ata ${anc})`
  if (best.da === 2 && best.db === 2) return `Kuzenler (ortak ata ${anc})`
  return `Uzak akraba (ortak ata ${anc})`
}

function gen(depth: number, who: string, male: boolean): string {
  const [x, y] = who.split(', ')
  if (depth === 1) return `${x[0].toLocaleUpperCase('tr') + x.slice(1)}, ${y} ${male ? 'babası' : 'annesi'}`
  if (depth === 2) return `${x[0].toLocaleUpperCase('tr') + x.slice(1)}, ${y} ${male ? 'dedesi' : 'büyükannesi'}`
  return `${x[0].toLocaleUpperCase('tr') + x.slice(1)}, ${y} atası`
}

export interface MilkSummary {
  month: string
  liters: number
  days: number
  perDay: number
}

/** Sürü toplamı kayıtlarından (animalId boş) aylık süt özeti. */
export function milkByMonth(records: MilkRecord[]): MilkSummary[] {
  const m = new Map<string, { liters: number; days: Set<string> }>()
  for (const r of records) {
    if (r.animalId) continue
    const k = r.date.slice(0, 7)
    const v = m.get(k) ?? { liters: 0, days: new Set<string>() }
    v.liters += r.liters
    v.days.add(r.date)
    m.set(k, v)
  }
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, liters: v.liters, days: v.days.size, perDay: v.liters / v.days.size }))
}

/** Hayvan bazlı süt ölçümlerinden ortalama günlük verim (L/gün) — en yüksekten. */
export function milkByAnimal(records: MilkRecord[]): { animalId: string; avg: number; tests: number; last: string }[] {
  const per = new Map<string, Map<string, number>>()
  for (const r of records) {
    if (!r.animalId) continue
    const days = per.get(r.animalId) ?? new Map<string, number>()
    days.set(r.date, (days.get(r.date) ?? 0) + r.liters)
    per.set(r.animalId, days)
  }
  return [...per.entries()].map(([animalId, days]) => {
    const vals = [...days.values()]
    return { animalId, avg: vals.reduce((s, x) => s + x, 0) / vals.length, tests: vals.length, last: [...days.keys()].sort().at(-1)! }
  }).sort((a, b) => b.avg - a.avg)
}
