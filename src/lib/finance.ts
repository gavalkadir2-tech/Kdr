import type { Transaction } from './types'

export const INCOME_CATEGORIES = ['Hayvan satışı', 'Süt satışı', 'Yapağı / yün', 'Gübre', 'Destek / hibe', 'Diğer gelir']
export const EXPENSE_CATEGORIES = ['Hayvan alımı', 'Yem', 'İlaç / veteriner', 'İşçilik / çoban', 'Mera / kira', 'Yakıt / nakliye', 'Malzeme / ekipman', 'Diğer gider']

export interface FinanceSummary {
  income: number
  expense: number
  net: number
  byCategory: { type: Transaction['type']; category: string; total: number }[]
  byMonth: { month: string; income: number; expense: number }[]
  perHeadCost: number
  perHeadNet: number
}

/** Dönem özeti. Koyun başı değerler dönemdeki ortalama yerine güncel aktif hayvan sayısına bölünür. */
export function summarize(txs: Transaction[], from: string, to: string, headCount: number): FinanceSummary {
  const list = txs.filter((t) => t.date >= from && t.date <= to)
  let income = 0
  let expense = 0
  const cat = new Map<string, { type: Transaction['type']; category: string; total: number }>()
  const months = new Map<string, { month: string; income: number; expense: number }>()
  for (const t of list) {
    if (t.type === 'gelir') income += t.amount
    else expense += t.amount
    const k = `${t.type}|${t.category}`
    const c = cat.get(k) ?? { type: t.type, category: t.category, total: 0 }
    c.total += t.amount
    cat.set(k, c)
    const m = t.date.slice(0, 7)
    const mm = months.get(m) ?? { month: m, income: 0, expense: 0 }
    if (t.type === 'gelir') mm.income += t.amount
    else mm.expense += t.amount
    months.set(m, mm)
  }
  const net = income - expense
  return {
    income, expense, net,
    byCategory: [...cat.values()].sort((a, b) => b.total - a.total),
    byMonth: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    perHeadCost: headCount ? expense / headCount : 0,
    perHeadNet: headCount ? net / headCount : 0,
  }
}
