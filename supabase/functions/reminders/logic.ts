// OTOMATİK KOPYA: src/lib altından scripts/copy-shared.mjs ile üretilir, elle düzenlemeyin.
import type { Animal, Breeding, Grazing, HealthEvent, HeatRecord, Pasture, StockItem } from './types.ts'

/** Koyunlarda ortalama gebelik süresi (gün). Irka göre 144-152 arasında değişir. */
export const GESTATION_DAYS = 147
/** Aşımdan sonra gebelik kontrolü (ultrason) için önerilen gün. */
export const PREGNANCY_CHECK_DAYS = 40
/** Hatırlatma penceresi (gün). */
export const REMINDER_WINDOW_DAYS = 14

export function todayISO(now: Date = new Date()): string {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parse(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

export function addDays(iso: string, days: number): string {
  const dt = parse(iso)
  dt.setUTCDate(dt.getUTCDate() + days)
  return dt.toISOString().slice(0, 10)
}

export function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((parse(toIso).getTime() - parse(fromIso).getTime()) / 86_400_000)
}

export function formatDate(iso?: string): string {
  if (!iso) return '-'
  const [y, m, d] = iso.split('-')
  return `${d}.${m}.${y}`
}

export function ageText(birthDate: string | undefined, today: string = todayISO()): string {
  if (!birthDate) return 'bilinmiyor'
  const days = daysBetween(birthDate, today)
  if (days < 0) return 'bilinmiyor'
  if (days < 60) return `${days} günlük`
  const [by, bm, bd] = birthDate.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  const months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0)
  if (months < 24) return `${months} aylık`
  const years = Math.floor(months / 12)
  const rest = months % 12
  return rest ? `${years} yaş ${rest} ay` : `${years} yaş`
}

export function expectedLambingDate(breedingDate: string, gestation = GESTATION_DAYS): string {
  return addDays(breedingDate, gestation)
}

export function pregnancyCheckDue(breedingDate: string): string {
  return addDays(breedingDate, PREGNANCY_CHECK_DAYS)
}

export interface Withdrawal {
  milkUntil?: string
  meatUntil?: string
}

/** Bir sağlık kaydının yasal bekleme süresi bitiş tarihleri (o günden itibaren ürün satılabilir). */
export function withdrawalEnd(ev: HealthEvent): Withdrawal {
  return {
    milkUntil: ev.milkWithdrawalDays ? addDays(ev.date, ev.milkWithdrawalDays) : undefined,
    meatUntil: ev.meatWithdrawalDays ? addDays(ev.date, ev.meatWithdrawalDays) : undefined,
  }
}

/** Hayvan için şu an devam eden en geç bekleme süreleri. */
export function activeWithdrawal(events: HealthEvent[], today: string = todayISO()): Withdrawal {
  let milk: string | undefined
  let meat: string | undefined
  for (const ev of events) {
    const w = withdrawalEnd(ev)
    if (w.milkUntil && w.milkUntil > today && (!milk || w.milkUntil > milk)) milk = w.milkUntil
    if (w.meatUntil && w.meatUntil > today && (!meat || w.meatUntil > meat)) meat = w.meatUntil
  }
  return { milkUntil: milk, meatUntil: meat }
}

export type ReminderKind = 'asi' | 'bekleme' | 'gebelik' | 'kuzulama' | 'stok' | 'mera' | 'kizginlik'

export interface Reminder {
  key: string // tekil anahtar (bildirim tekrarını önlemek için)
  kind: ReminderKind
  date: string
  title: string
  detail?: string
  animalId?: string
  overdue: boolean
}

export interface ReminderInput {
  animals: Animal[]
  health: HealthEvent[]
  breedings: Breeding[]
  stock: StockItem[]
  pastures?: Pasture[]
  grazings?: Grazing[]
  heats?: HeatRecord[]
  today?: string
  windowDays?: number
}

export function computeReminders(input: ReminderInput): Reminder[] {
  const today = input.today ?? todayISO()
  const until = addDays(today, input.windowDays ?? REMINDER_WINDOW_DAYS)
  const active = new Map(input.animals.filter((a) => a.status === 'aktif').map((a) => [a.id, a]))
  const label = (id: string) => {
    const a = active.get(id)
    return a ? `${a.tag}${a.name ? ` (${a.name})` : ''}` : ''
  }
  const out: Reminder[] = []

  // Aşı / ilaç tekrarları: aynı hayvan + ürün için yalnızca en son kaydın tarihi geçerli.
  const latest = new Map<string, HealthEvent>()
  for (const ev of input.health) {
    const k = `${ev.animalId}|${(ev.product ?? '').toLowerCase()}|${ev.type}`
    const prev = latest.get(k)
    if (!prev || ev.date > prev.date) latest.set(k, ev)
  }
  for (const ev of latest.values()) {
    if (!ev.nextDueDate || !active.has(ev.animalId) || ev.nextDueDate > until) continue
    out.push({
      key: `asi:${ev.id}:${ev.nextDueDate}`,
      kind: 'asi',
      date: ev.nextDueDate,
      title: `${label(ev.animalId)}: ${ev.product ?? 'Uygulama'} tekrarı`,
      animalId: ev.animalId,
      overdue: ev.nextDueDate < today,
    })
  }

  // Bekleme süresi bitişleri (yalnızca gelecekte bitenler).
  for (const ev of input.health) {
    if (!active.has(ev.animalId)) continue
    const w = withdrawalEnd(ev)
    for (const [what, d] of [['süt', w.milkUntil], ['et', w.meatUntil]] as const) {
      if (d && d >= today && d <= until) {
        out.push({
          key: `bekleme:${ev.id}:${what}`,
          kind: 'bekleme',
          date: d,
          title: `${label(ev.animalId)}: ${what} bekleme süresi bitiyor`,
          detail: ev.product,
          animalId: ev.animalId,
          overdue: false,
        })
      }
    }
  }

  // Üreme: gebelik kontrolü ve tahmini kuzulama.
  for (const b of input.breedings) {
    if (!active.has(b.eweId) || b.lambingDate) continue
    if (b.pregnancyResult === 'beklemede') {
      const due = pregnancyCheckDue(b.date)
      if (due <= until) {
        out.push({
          key: `gebelik:${b.id}`,
          kind: 'gebelik',
          date: due,
          title: `${label(b.eweId)}: gebelik kontrolü`,
          animalId: b.eweId,
          overdue: due < today,
        })
      }
    }
    if (b.pregnancyResult !== 'bos') {
      const due = expectedLambingDate(b.date)
      if (due <= until) {
        out.push({
          key: `kuzulama:${b.id}`,
          kind: 'kuzulama',
          date: due,
          title: `${label(b.eweId)}: tahmini kuzulama`,
          animalId: b.eweId,
          overdue: due < today,
        })
      }
    }
  }

  // Düşük stok.
  for (const s of input.stock) {
    if (s.quantity <= s.minQuantity) {
      out.push({
        key: `stok:${s.id}:${today}`,
        kind: 'stok',
        date: today,
        title: `Düşük stok: ${s.name}`,
        detail: `${s.quantity} ${s.unit} kaldı (alt sınır ${s.minQuantity})`,
        overdue: false,
      })
    }
  }

  // Mera: planlanan otlatma süresi dolan parseller.
  const pastureName = new Map((input.pastures ?? []).map((p) => [p.id, p.name]))
  for (const g of input.grazings ?? []) {
    if (g.endDate || !g.plannedDays || !pastureName.has(g.pastureId)) continue
    const due = addDays(g.startDate, g.plannedDays)
    if (due <= until) {
      out.push({
        key: `mera:${g.id}`,
        kind: 'mera',
        date: due,
        title: `${pastureName.get(g.pastureId)}: otlatma süresi doluyor, sürüyü taşıyın`,
        overdue: due < today,
      })
    }
  }

  // Kızgınlık: son görülen kızgınlıktan 17 gün sonrası (arada aşım yoksa).
  const lastHeat = new Map<string, string>()
  for (const h of input.heats ?? []) if (!lastHeat.has(h.eweId) || h.date > lastHeat.get(h.eweId)!) lastHeat.set(h.eweId, h.date)
  for (const [eweId, last] of lastHeat) {
    if (!active.has(eweId)) continue
    if (input.breedings.some((b) => b.eweId === eweId && b.date >= last && b.pregnancyResult !== 'bos')) continue
    let next = addDays(last, HEAT_CYCLE_DAYS)
    while (next < today) next = addDays(next, HEAT_CYCLE_DAYS)
    if (next <= until) {
      out.push({ key: `kizginlik:${eweId}:${next}`, kind: 'kizginlik', date: next, title: `${label(eweId)}: beklenen kızgınlık`, animalId: eweId, overdue: false })
    }
  }

  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** Koyunlarda kızgınlık döngüsü ~17 gün. */
export const HEAT_CYCLE_DAYS = 17

export type PastureState =
  | { kind: 'otlatiliyor'; grazing: Grazing; days: number; plannedLeft?: number }
  | { kind: 'dinleniyor'; days: number; left: number }
  | { kind: 'hazir'; days?: number }

/** Otlağın bugünkü durumu: otlatılıyor mu, dinleniyor mu, hazır mı. */
export function pastureState(p: Pasture, grazings: Grazing[], today: string = todayISO()): PastureState {
  const mine = grazings.filter((g) => g.pastureId === p.id)
  const active = mine.find((g) => !g.endDate && g.startDate <= today)
  if (active) {
    const days = daysBetween(active.startDate, today)
    return { kind: 'otlatiliyor', grazing: active, days, plannedLeft: active.plannedDays ? active.plannedDays - days : undefined }
  }
  const lastEnd = mine.map((g) => g.endDate).filter((d): d is string => !!d).sort().at(-1)
  if (!lastEnd) return { kind: 'hazir' }
  const days = daysBetween(lastEnd, today)
  return days >= p.restDays ? { kind: 'hazir', days } : { kind: 'dinleniyor', days, left: p.restDays - days }
}

/** Otlatma gün sayısı (bitmemişse bugüne kadar). */
export function grazingDays(g: Grazing, today: string = todayISO()): number {
  return daysBetween(g.startDate, g.endDate ?? today)
}

export interface FeedCost {
  dailyTotal: number
  perHead: number
  headCount: number
}

/** Yem ve saman kalemlerinin günlük tüketimi x birim maliyetinden sürü ve koyun başı günlük maliyet. */
export function dailyFeedCost(stock: StockItem[], headCount: number): FeedCost {
  const dailyTotal = stock
    .filter((s) => (s.category === 'yem' || s.category === 'saman') && s.dailyUsage && s.unitCost)
    .reduce((sum, s) => sum + (s.dailyUsage ?? 0) * (s.unitCost ?? 0), 0)
  return { dailyTotal, perHead: headCount > 0 ? dailyTotal / headCount : 0, headCount }
}

/** Stok kaç gün yeter? Günlük tüketim yoksa undefined. */
export function daysOfStock(item: StockItem): number | undefined {
  if (!item.dailyUsage || item.dailyUsage <= 0) return undefined
  return Math.floor(item.quantity / item.dailyUsage)
}

export function formatMoney(n: number): string {
  return n.toLocaleString('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 })
}
