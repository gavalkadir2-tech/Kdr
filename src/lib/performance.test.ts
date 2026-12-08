import { describe, expect, it } from 'vitest'
import { flockStats, lambGrowth, milkByAnimal, milkByMonth, nextHeat, relationship } from './performance'
import type { Animal, Breeding, MilkRecord } from './types'

const b = { createdAt: '', updatedAt: '' }
const A = (id: string, sex: Animal['sex'], motherId?: string, fatherId?: string, extra: Partial<Animal> = {}): Animal =>
  ({ ...b, id, tag: id.toUpperCase(), sex, status: 'aktif', motherId, fatherId, ...extra })

describe('akrabalık', () => {
  const animals = [
    A('dede', 'erkek'), A('nine', 'disi'),
    A('ana', 'disi', 'nine', 'dede'), A('dayi', 'erkek', 'nine', 'dede'),
    A('koc', 'erkek'), A('kuzu', 'disi', 'ana', 'koc'), A('kuzu2', 'erkek', 'ana', 'koc'),
    A('yabanci', 'erkek'), A('kuzen', 'erkek', undefined, 'dayi'),
  ]
  it('ebeveyn, kardeş, dede ve kuzen ilişkilerini bulur', () => {
    expect(relationship(animals, 'kuzu', 'koc')).toContain('babası')
    expect(relationship(animals, 'kuzu', 'kuzu2')).toBe('Öz kardeşler')
    expect(relationship(animals, 'kuzu', 'dede')).toContain('dedesi')
    expect(relationship(animals, 'kuzu', 'dayi')).toContain('yeğen')
    expect(relationship(animals, 'kuzu', 'kuzen')).toContain('Kuzen')
    expect(relationship(animals, 'kuzu', 'yabanci')).toBeUndefined()
  })
})

describe('sürü verimi', () => {
  const animals = [A('e1', 'disi'), A('l1', 'disi', 'e1', undefined, { birthDate: '2026-02-01', birthWeight: 4 }), A('l2', 'erkek', 'e1', undefined, { birthDate: '2026-02-01', birthWeight: 5, status: 'oldu' })]
  const br: Breeding[] = [
    { ...b, id: 'b1', eweId: 'e1', date: '2025-09-07', method: 'dogal', pregnancyResult: 'gebe', lambingDate: '2026-02-01', lambCount: 2 },
    { ...b, id: 'b2', eweId: 'e2', date: '2025-09-10', method: 'dogal', pregnancyResult: 'bos' },
  ]
  it('gebelik oranı, doğum başı kuzu, ikiz oranı ve yaşama oranını hesaplar', () => {
    const s = flockStats(animals, br, '2025-01-01', '2026-12-31')
    expect(s).toMatchObject({ pregnancyRate: 0.5, lambings: 1, lambs: 2, litterSize: 2, twinRate: 1, survival: 0.5, avgBirthWeight: 4.5 })
  })
  it('kuzu günlük artışını hesaplar', () => {
    const g = lambGrowth(animals[1], [{ ...b, id: 'w', animalId: 'l1', date: '2026-05-02', kg: 31 }])!
    expect(g.ageDays).toBe(90)
    expect(Math.round(g.adg)).toBe(300)
    expect(g.adjusted90).toBeCloseTo(31)
  })
})

describe('kızgınlık ve süt', () => {
  it('17 günlük döngüyle sonraki kızgınlığı verir, aşım olduysa vermez', () => {
    const h = [{ ...b, id: 'h', eweId: 'e1', date: '2026-11-01' }]
    expect(nextHeat(h, [], 'e1', '2026-11-10')).toBe('2026-11-18')
    expect(nextHeat(h, [], 'e1', '2026-12-08')).toBe('2026-12-22')
    expect(nextHeat(h, [{ ...b, id: 'x', eweId: 'e1', date: '2026-11-02', method: 'dogal', pregnancyResult: 'beklemede' }], 'e1', '2026-11-10')).toBeUndefined()
  })
  it('süt özetleri', () => {
    const r: MilkRecord[] = [
      { ...b, id: '1', date: '2026-05-01', liters: 100 }, { ...b, id: '2', date: '2026-05-02', liters: 120 },
      { ...b, id: '3', date: '2026-05-01', liters: 1.2, animalId: 'a' }, { ...b, id: '4', date: '2026-05-01', liters: 0.8, animalId: 'a' },
      { ...b, id: '5', date: '2026-05-01', liters: 1.5, animalId: 'c' },
    ]
    expect(milkByMonth(r)).toEqual([{ month: '2026-05', liters: 220, days: 2, perDay: 110 }])
    expect(milkByAnimal(r).map((x) => [x.animalId, x.avg])).toEqual([['a', 2], ['c', 1.5]])
  })
})
