import { describe, expect, it } from 'vitest'
import {
  activeWithdrawal, addDays, ageText, computeReminders, dailyFeedCost, daysOfStock,
  expectedLambingDate, pastureState, withdrawalEnd,
} from './logic'
import type { Animal, Breeding, Grazing, HealthEvent, Pasture, StockItem } from './types'

const base = { createdAt: '', updatedAt: '' }
const ewe: Animal = { ...base, id: 'a1', tag: 'TR001', sex: 'disi', status: 'aktif' }
const sold: Animal = { ...base, id: 'a2', tag: 'TR002', sex: 'disi', status: 'satildi' }

describe('tarih yardımcıları', () => {
  it('gün ekler, ay ve yıl geçişlerini doğru yapar', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
  })
  it('tahmini kuzulama 147 gün sonradır', () => {
    expect(expectedLambingDate('2026-09-01')).toBe('2027-01-26')
  })
  it('yaşı okunur yazar', () => {
    expect(ageText('2026-12-01', '2026-12-07')).toBe('6 günlük')
    expect(ageText('2026-06-08', '2026-12-07')).toBe('5 aylık')
    expect(ageText('2023-06-07', '2026-12-07')).toBe('3 yaş 6 ay')
    expect(ageText(undefined)).toBe('bilinmiyor')
  })
})

describe('bekleme süreleri', () => {
  const ev: HealthEvent = {
    ...base, id: 'h1', animalId: 'a1', type: 'ilac', date: '2026-12-01',
    milkWithdrawalDays: 5, meatWithdrawalDays: 28,
  }
  it('bitiş tarihlerini hesaplar', () => {
    expect(withdrawalEnd(ev)).toEqual({ milkUntil: '2026-12-06', meatUntil: '2026-12-29' })
  })
  it('yalnızca devam eden süreleri döndürür', () => {
    expect(activeWithdrawal([ev], '2026-12-07')).toEqual({ milkUntil: undefined, meatUntil: '2026-12-29' })
  })
})

describe('hatırlatıcılar', () => {
  const today = '2026-12-07'
  it('aşı tekrarı, gebelik kontrolü, kuzulama ve düşük stok üretir', () => {
    const health: HealthEvent[] = [
      { ...base, id: 'h1', animalId: 'a1', type: 'asi', product: 'Şap', date: '2026-06-10', nextDueDate: '2026-12-10' },
      { ...base, id: 'h2', animalId: 'a2', type: 'asi', product: 'Şap', date: '2026-06-10', nextDueDate: '2026-12-10' },
    ]
    const breedings: Breeding[] = [
      { ...base, id: 'b1', eweId: 'a1', date: '2026-10-30', method: 'dogal', pregnancyResult: 'beklemede' },
      { ...base, id: 'b2', eweId: 'a1', date: '2026-07-15', method: 'dogal', pregnancyResult: 'gebe' },
    ]
    const stock: StockItem[] = [
      { ...base, id: 's1', name: 'Arpa', category: 'yem', unit: 'kg', quantity: 50, minQuantity: 100 },
    ]
    const r = computeReminders({ animals: [ewe, sold], health, breedings, stock, today })
    expect(r.map((x) => x.kind).sort()).toEqual(['asi', 'gebelik', 'kuzulama', 'stok'])
    expect(r.find((x) => x.kind === 'gebelik')?.date).toBe('2026-12-09')
    expect(r.find((x) => x.kind === 'kuzulama')?.date).toBe('2026-12-09')
  })
  it('aynı ürün için yalnızca son kaydın tekrar tarihini kullanır', () => {
    const health: HealthEvent[] = [
      { ...base, id: 'h1', animalId: 'a1', type: 'asi', product: 'Şap', date: '2026-01-01', nextDueDate: '2026-07-01' },
      { ...base, id: 'h2', animalId: 'a1', type: 'asi', product: 'Şap', date: '2026-07-01', nextDueDate: '2027-01-01' },
    ]
    const r = computeReminders({ animals: [ewe], health, breedings: [], stock: [], today })
    expect(r).toHaveLength(0)
  })
  it('boş çıkan veya doğurmuş aşımlar için kuzulama hatırlatmaz', () => {
    const breedings: Breeding[] = [
      { ...base, id: 'b1', eweId: 'a1', date: '2026-07-15', method: 'dogal', pregnancyResult: 'bos' },
      { ...base, id: 'b2', eweId: 'a1', date: '2026-07-15', method: 'dogal', pregnancyResult: 'gebe', lambingDate: '2026-12-05' },
    ]
    expect(computeReminders({ animals: [ewe], health: [], breedings, stock: [], today })).toHaveLength(0)
  })
})

describe('yem maliyeti ve stok', () => {
  const stock: StockItem[] = [
    { ...base, id: 's1', name: 'Arpa', category: 'yem', unit: 'kg', quantity: 1000, minQuantity: 100, unitCost: 12, dailyUsage: 50 },
    { ...base, id: 's2', name: 'Saman', category: 'saman', unit: 'balya', quantity: 40, minQuantity: 10, unitCost: 150, dailyUsage: 2 },
    { ...base, id: 's3', name: 'İvermektin', category: 'ilac', unit: 'ml', quantity: 500, minQuantity: 100, unitCost: 3, dailyUsage: 10 },
  ]
  it('yalnızca yem ve samanı sayar', () => {
    expect(dailyFeedCost(stock, 100)).toEqual({ dailyTotal: 900, perHead: 9, headCount: 100 })
  })
  it('stokun kaç gün yeteceğini hesaplar', () => {
    expect(daysOfStock(stock[0])).toBe(20)
    expect(daysOfStock({ ...stock[0], dailyUsage: undefined })).toBeUndefined()
  })
})

describe('mera', () => {
  const p: Pasture = { ...base, id: 'p1', name: 'Kuzey yamaç', restDays: 30 }
  const g = (start: string, end?: string, planned?: number): Grazing => ({ ...base, id: start, pastureId: 'p1', startDate: start, endDate: end, plannedDays: planned })
  it('otlatılan, dinlenen ve hazır durumlarını ayırır', () => {
    expect(pastureState(p, [], '2026-12-08')).toEqual({ kind: 'hazir' })
    expect(pastureState(p, [g('2026-12-01', undefined, 10)], '2026-12-08')).toMatchObject({ kind: 'otlatiliyor', days: 7, plannedLeft: 3 })
    expect(pastureState(p, [g('2026-10-01', '2026-11-28')], '2026-12-08')).toEqual({ kind: 'dinleniyor', days: 10, left: 20 })
    expect(pastureState(p, [g('2026-09-01', '2026-10-01')], '2026-12-08')).toMatchObject({ kind: 'hazir', days: 68 })
  })
  it('planlanan süresi dolan otlatma için hatırlatır', () => {
    const r = computeReminders({ animals: [], health: [], breedings: [], stock: [], pastures: [p], grazings: [g('2026-12-01', undefined, 10)], today: '2026-12-08' })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ kind: 'mera', date: '2026-12-11' })
  })
})
