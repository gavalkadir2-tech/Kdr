import { describe, expect, it } from 'vitest'
import { summarize } from './finance'
import type { Transaction } from './types'

const t = (date: string, type: Transaction['type'], category: string, amount: number): Transaction =>
  ({ id: date + category, createdAt: '', updatedAt: '', date, type, category, amount })

describe('finans özeti', () => {
  const txs = [
    t('2026-01-10', 'gelir', 'Hayvan satışı', 10000),
    t('2026-01-20', 'gider', 'Yem', 3000),
    t('2026-02-05', 'gider', 'Yem', 1000),
    t('2026-02-06', 'gider', 'İlaç / veteriner', 500),
    t('2025-12-31', 'gelir', 'Süt satışı', 999),
  ]
  it('dönem toplamlarını ve koyun başı değerleri hesaplar', () => {
    const s = summarize(txs, '2026-01-01', '2026-12-31', 10)
    expect(s).toMatchObject({ income: 10000, expense: 4500, net: 5500, perHeadCost: 450, perHeadNet: 550 })
    expect(s.byCategory[0]).toEqual({ type: 'gelir', category: 'Hayvan satışı', total: 10000 })
    expect(s.byCategory.find((c) => c.category === 'Yem')?.total).toBe(4000)
    expect(s.byMonth).toEqual([
      { month: '2026-01', income: 10000, expense: 3000 },
      { month: '2026-02', income: 0, expense: 1500 },
    ])
  })
  it('hayvan yoksa sıfıra bölmez', () => {
    expect(summarize(txs, '2026-01-01', '2026-12-31', 0).perHeadCost).toBe(0)
  })
})
