import Dexie, { type EntityTable } from 'dexie'
import type { Animal, Base, Breeding, HealthEvent, StockItem, StockMovement, WeightRecord } from './types'

export class SuruDB extends Dexie {
  animals!: EntityTable<Animal, 'id'>
  weights!: EntityTable<WeightRecord, 'id'>
  health!: EntityTable<HealthEvent, 'id'>
  breedings!: EntityTable<Breeding, 'id'>
  stock!: EntityTable<StockItem, 'id'>
  stockMoves!: EntityTable<StockMovement, 'id'>

  constructor() {
    super('suru')
    this.version(1).stores({
      animals: 'id, &tag, sex, status, motherId, fatherId, updatedAt',
      weights: 'id, animalId, date, updatedAt',
      health: 'id, animalId, type, date, nextDueDate, updatedAt',
      breedings: 'id, eweId, ramId, date, updatedAt',
      stock: 'id, category, name, updatedAt',
      stockMoves: 'id, itemId, date, updatedAt',
    })
  }
}

export const db = new SuruDB()

export function newId(): string {
  return crypto.randomUUID()
}

type Fields<T extends Base> = Omit<T, keyof Base> & Partial<Pick<T, 'id'>>

export function stamp<T extends Base>(data: Fields<T>): T {
  const now = new Date().toISOString()
  return { ...data, id: data.id ?? newId(), createdAt: now, updatedAt: now } as T
}

export function touched<T extends object>(changes: T): T & { updatedAt: string } {
  return { ...changes, updatedAt: new Date().toISOString() }
}

export const TABLES = ['animals', 'weights', 'health', 'breedings', 'stock', 'stockMoves'] as const

export async function exportAll(): Promise<string> {
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES) data[t] = await db.table(t).toArray()
  return JSON.stringify({ app: 'suru', version: 1, exportedAt: new Date().toISOString(), data }, null, 2)
}

export async function importAll(json: string): Promise<void> {
  const parsed = JSON.parse(json)
  if (parsed?.app !== 'suru' || typeof parsed.data !== 'object') throw new Error('Geçersiz yedek dosyası')
  await db.transaction('rw', TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear()
      const rows = parsed.data[t]
      if (Array.isArray(rows)) await db.table(t).bulkPut(rows)
    }
  })
}

/** Stok hareketini kaydeder ve miktarı günceller. */
export async function moveStock(itemId: string, delta: number, date: string, note?: string) {
  await db.transaction('rw', db.stock, db.stockMoves, async () => {
    const item = await db.stock.get(itemId)
    if (!item) throw new Error('Stok kalemi bulunamadı')
    await db.stock.update(itemId, touched({ quantity: Math.round((item.quantity + delta) * 1000) / 1000 }))
    await db.stockMoves.add(stamp<StockMovement>({ itemId, date, delta, note }))
  })
}
