import { ageText, expectedLambingDate, withdrawalEnd } from './logic'
import type { Animal, Breeding, Group, HealthEvent, StockItem, Transaction } from './types'

export type Cell = string | number | undefined
export interface Report {
  title: string
  columns: string[]
  rows: Cell[][]
  note?: string
}

export interface ReportData {
  animals: Animal[]
  health: HealthEvent[]
  breedings: Breeding[]
  stock: StockItem[]
  transactions: Transaction[]
  groups: Group[]
}

export type ReportKind = 'envanter' | 'hareket' | 'ilac' | 'kuzulama' | 'finans' | 'stok'

export const REPORTS: { kind: ReportKind; label: string; dated: boolean }[] = [
  { kind: 'envanter', label: 'Sürü envanteri (hayvan listesi)', dated: false },
  { kind: 'hareket', label: 'Hayvan hareketleri (doğum, ölüm, satış, alış) — TÜRKVET girişi için', dated: true },
  { kind: 'ilac', label: 'İlaç ve aşı kayıt defteri', dated: true },
  { kind: 'kuzulama', label: 'Kuzulama raporu', dated: true },
  { kind: 'finans', label: 'Gelir-gider dökümü', dated: true },
  { kind: 'stok', label: 'Stok durumu', dated: false },
]

const SEX = { disi: 'Dişi', erkek: 'Erkek' } as const
const HEALTH = { asi: 'Aşı', ilac: 'İlaç', veteriner: 'Veteriner', tedavi: 'Tedavi' } as const

/** Tabloda ve Excel'de gün.ay.yıl */
export function d(iso?: string): string {
  if (!iso) return ''
  const [y, m, dd] = iso.split('-')
  return `${dd}.${m}.${y}`
}

export function buildReport(kind: ReportKind, data: ReportData, from: string, to: string, today: string): Report {
  const byId = new Map(data.animals.map((a) => [a.id, a]))
  const tag = (id?: string) => (id ? (byId.get(id)?.tag ?? '?') : '')
  const groupName = new Map(data.groups.map((g) => [g.id, g.name]))
  const inRange = (x?: string) => !!x && x >= from && x <= to

  switch (kind) {
    case 'envanter': {
      const list = data.animals.filter((a) => a.status === 'aktif').sort((a, b) => a.tag.localeCompare(b.tag, 'tr'))
      return {
        title: 'Sürü envanteri',
        columns: ['Küpe no', 'Ad', 'Irk', 'Cinsiyet', 'Doğum tarihi', 'Yaş', 'Ana küpe', 'Baba küpe', 'Grup'],
        rows: list.map((a) => [a.tag, a.name, a.breed, SEX[a.sex], d(a.birthDate), ageText(a.birthDate, today), tag(a.motherId), tag(a.fatherId), a.groupId ? groupName.get(a.groupId) : '']),
        note: `Toplam ${list.length} baş: ${list.filter((a) => a.sex === 'disi').length} dişi, ${list.filter((a) => a.sex === 'erkek').length} erkek.`,
      }
    }
    case 'hareket': {
      const buys = new Map(data.transactions.filter((t) => t.category === 'Hayvan alımı' && t.animalId).map((t) => [t.animalId!, t]))
      const sales = new Map(data.transactions.filter((t) => t.category === 'Hayvan satışı' && t.animalId).map((t) => [t.animalId!, t]))
      const rows: Cell[][] = []
      for (const a of data.animals) {
        const buy = buys.get(a.id)
        if (buy && inRange(buy.date)) rows.push([d(buy.date), 'Alış', a.tag, SEX[a.sex], a.breed, d(a.birthDate), '', buy.party])
        else if (inRange(a.birthDate) && a.motherId) rows.push([d(a.birthDate), 'Doğum', a.tag, SEX[a.sex], a.breed, d(a.birthDate), tag(a.motherId), a.status === 'oldu' && a.exitDate === a.birthDate ? 'Ölü doğum' : ''])
        if (a.status !== 'aktif' && inRange(a.exitDate) && !(a.status === 'oldu' && a.exitDate === a.birthDate)) {
          rows.push([d(a.exitDate), a.status === 'oldu' ? 'Ölüm' : (a.exitReason?.startsWith('Kesim') ? 'Kesim' : 'Satış'), a.tag, SEX[a.sex], a.breed, d(a.birthDate), tag(a.motherId), a.status === 'oldu' ? a.exitReason : sales.get(a.id)?.party])
        }
      }
      rows.sort((x, y) => String(x[0]).split('.').reverse().join('').localeCompare(String(y[0]).split('.').reverse().join('')))
      return {
        title: 'Hayvan hareketleri',
        columns: ['Tarih', 'Olay', 'Küpe no', 'Cinsiyet', 'Irk', 'Doğum tarihi', 'Ana küpe', 'Alıcı / satıcı / neden'],
        rows,
        note: 'Doğum, ölüm ve satışları yasal süresi içinde e-Devlet / TÜRKVET üzerinden bildirin. Bu liste girişi kolaylaştırmak içindir, resmi bildirim yerine geçmez.',
      }
    }
    case 'ilac': {
      const list = data.health.filter((h) => inRange(h.date)).sort((a, b) => a.date.localeCompare(b.date))
      return {
        title: 'İlaç ve aşı kayıt defteri',
        columns: ['Tarih', 'Küpe no', 'Tür', 'Ürün', 'Doz', 'Süt bekleme bitişi', 'Et bekleme bitişi', 'Veteriner', 'Not'],
        rows: list.map((h) => {
          const w = withdrawalEnd(h)
          return [d(h.date), tag(h.animalId), HEALTH[h.type], h.product, h.dose, d(w.milkUntil), d(w.meatUntil), h.vet, h.notes]
        }),
      }
    }
    case 'kuzulama': {
      const list = data.breedings.filter((b) => inRange(b.lambingDate ?? expectedLambingDate(b.date))).sort((a, b) => a.date.localeCompare(b.date))
      const lambsOf = (b: Breeding) => data.animals.filter((a) => a.motherId === b.eweId && a.birthDate === b.lambingDate)
      let total = 0
      const rows = list.map((b) => {
        const lambs = lambsOf(b)
        total += b.lambCount ?? 0
        return [tag(b.eweId), tag(b.ramId), d(b.date), b.pregnancyResult === 'gebe' ? 'Gebe' : b.pregnancyResult === 'bos' ? 'Boş' : 'Bekliyor',
          d(expectedLambingDate(b.date)), d(b.lambingDate), b.lambCount ?? '', lambs.map((l) => `${l.tag} ${SEX[l.sex][0]}${l.birthWeight ? ` ${l.birthWeight}kg` : ''}`).join(', ')]
      })
      const lambed = list.filter((b) => b.lambingDate).length
      return {
        title: 'Kuzulama raporu',
        columns: ['Koyun', 'Koç', 'Aşım', 'Gebelik', 'Tahmini doğum', 'Doğum', 'Kuzu sayısı', 'Kuzular'],
        rows,
        note: lambed ? `${lambed} doğum, ${total} kuzu, doğum başına ${(total / lambed).toFixed(2)} kuzu.` : undefined,
      }
    }
    case 'finans': {
      const list = data.transactions.filter((t) => inRange(t.date)).sort((a, b) => a.date.localeCompare(b.date))
      const inc = list.filter((t) => t.type === 'gelir').reduce((s, t) => s + t.amount, 0)
      const exp = list.filter((t) => t.type === 'gider').reduce((s, t) => s + t.amount, 0)
      return {
        title: 'Gelir-gider dökümü',
        columns: ['Tarih', 'Tür', 'Kategori', 'Tutar (TL)', 'Küpe no', 'Alıcı / satıcı', 'Not'],
        rows: list.map((t) => [d(t.date), t.type === 'gelir' ? 'Gelir' : 'Gider', t.category, t.type === 'gelir' ? t.amount : -t.amount, tag(t.animalId), t.party, t.note]),
        note: `Gelir ${inc.toFixed(2)} TL, gider ${exp.toFixed(2)} TL, net ${(inc - exp).toFixed(2)} TL.`,
      }
    }
    case 'stok': {
      const list = [...data.stock].sort((a, b) => a.name.localeCompare(b.name, 'tr'))
      return {
        title: 'Stok durumu',
        columns: ['Kalem', 'Kategori', 'Miktar', 'Birim', 'Alt sınır', 'Birim fiyat (TL)', 'Değer (TL)', 'Günlük tüketim', 'Kaç gün yeter'],
        rows: list.map((s) => [s.name, s.category, s.quantity, s.unit, s.minQuantity, s.unitCost, s.unitCost !== undefined ? Math.round(s.unitCost * s.quantity * 100) / 100 : '',
          s.dailyUsage, s.dailyUsage ? Math.floor(s.quantity / s.dailyUsage) : '']),
      }
    }
  }
}

/** Raporu Excel (.xlsx) olarak indirir. Kütüphane yalnızca gerektiğinde yüklenir. */
export async function downloadXlsx(r: Report, fileName: string) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const header = r.columns.map((c) => ({ value: c, fontWeight: 'bold' as const }))
  const body = r.rows.map((row) => row.map((v) => (v === undefined || v === '' ? null : { value: v })))
  const extra = r.note ? [[], [{ value: r.note }]] : []
  await writeXlsxFile([header, ...body, ...extra] as never, {
    sheet: r.title.slice(0, 31),
    columns: r.columns.map((c) => ({ width: Math.max(10, Math.min(40, c.length + 4)) })),
    stickyRowsCount: 1,
  } as never).toFile(fileName)
}
