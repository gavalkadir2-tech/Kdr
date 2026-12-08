import Dexie, { type EntityTable } from 'dexie'
import type { Animal, Base, Breeding, HealthEvent, StockItem, StockMovement, Transaction, WeightRecord, Pasture, Grazing, Group, MilkRecord, HeatRecord } from './types'

/** Silinen kaydın izi: senkron bu kaydı sunucuda da silindi olarak işaretler. */
export interface Tombstone {
  id: string
  tbl: string
  deletedAt: string
}

export class SuruDB extends Dexie {
  animals!: EntityTable<Animal, 'id'>
  weights!: EntityTable<WeightRecord, 'id'>
  health!: EntityTable<HealthEvent, 'id'>
  breedings!: EntityTable<Breeding, 'id'>
  stock!: EntityTable<StockItem, 'id'>
  stockMoves!: EntityTable<StockMovement, 'id'>
  tombstones!: EntityTable<Tombstone, 'id'>
  transactions!: EntityTable<Transaction, 'id'>
  pastures!: EntityTable<Pasture, 'id'>
  grazings!: EntityTable<Grazing, 'id'>
  groups!: EntityTable<Group, 'id'>
  milk!: EntityTable<MilkRecord, 'id'>
  heats!: EntityTable<HeatRecord, 'id'>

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
    // v2: silinen kayıtların izi (bulut senkronu için)
    this.version(2).stores({ tombstones: 'id, tbl, deletedAt' })
    // v3: finans
    this.version(3).stores({ transactions: 'id, date, type, category, animalId, updatedAt' })
    // v4: mera
    this.version(4).stores({
      pastures: 'id, name, updatedAt',
      grazings: 'id, pastureId, groupId, startDate, updatedAt',
      groups: 'id, name, updatedAt',
      weights: 'id, animalId, date, createdAt, updatedAt',
      animals: 'id, &tag, sex, status, motherId, fatherId, groupId, updatedAt',
    })
    // v5: verim
    this.version(5).stores({ milk: 'id, date, animalId, groupId, updatedAt', heats: 'id, eweId, date, updatedAt' })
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

/** Senkronlanan ve yedeklenen veri tabloları. */
export const TABLES = ['animals', 'weights', 'health', 'breedings', 'stock', 'stockMoves', 'transactions', 'pastures', 'grazings', 'groups', 'milk', 'heats'] as const
export type TableName = (typeof TABLES)[number]

/** Kayıtları siler ve senkron için iz bırakır. Uygulamada silme her zaman bu yolla yapılmalı. */
export async function remove(tbl: TableName, ids: string | string[]): Promise<void> {
  const list = Array.isArray(ids) ? ids : [ids]
  if (list.length === 0) return
  const deletedAt = new Date().toISOString()
  await db.transaction('rw', db.table(tbl), db.tombstones, async () => {
    await db.table(tbl).bulkDelete(list)
    await db.tombstones.bulkPut(list.map((id) => ({ id, tbl, deletedAt })))
  })
}

/** Bir dizinden eşleşen kayıtların kimlikleri. */
export async function idsWhere(tbl: TableName, index: string, value: string): Promise<string[]> {
  return (await db.table(tbl).where(index).equals(value).primaryKeys()) as string[]
}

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
  // Geri yüklenen veriler buluta yeniden gönderilsin.
  localStorage.removeItem('suru:lastPushAt')
}

/** Stok hareketini kaydeder ve miktarı günceller. */
export async function moveStock(itemId: string, delta: number, date: string, note?: string, cost?: number) {
  await db.transaction('rw', db.stock, db.stockMoves, db.transactions, async () => {
    const item = await db.stock.get(itemId)
    if (!item) throw new Error('Stok kalemi bulunamadı')
    const changes: Partial<StockItem> = { quantity: Math.round((item.quantity + delta) * 1000) / 1000 }
    // Alımda birim fiyatı güncelle, gider olarak finansa işle.
    if (cost && delta > 0) {
      changes.unitCost = Math.round((cost / delta) * 100) / 100
      await db.transactions.add(stamp<Transaction>({
        date, type: 'gider', category: STOCK_CATEGORY_TX[item.category], amount: cost, stockItemId: itemId, quantity: delta,
        note: `${item.name} alımı${note ? ` · ${note}` : ''}`,
      }))
    }
    await db.stock.update(itemId, touched(changes))
    await db.stockMoves.add(stamp<StockMovement>({ itemId, date, delta, note }))
  })
}

const STOCK_CATEGORY_TX: Record<StockItem['category'], string> = { yem: 'Yem', saman: 'Yem', ilac: 'İlaç / veteriner', malzeme: 'Malzeme / ekipman' }
