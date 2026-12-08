import { describe, expect, it } from 'vitest'
import { buildReport, type ReportData } from './reports'

const b = { createdAt: '', updatedAt: '' }
const data: ReportData = {
  animals: [
    { ...b, id: 'm', tag: 'TR1', sex: 'disi', status: 'aktif', birthDate: '2022-01-01', breed: 'Akkaraman' },
    { ...b, id: 'k', tag: 'TR2', sex: 'erkek', status: 'aktif', birthDate: '2026-03-01', motherId: 'm', birthWeight: 4 },
    { ...b, id: 's', tag: 'TR3', sex: 'erkek', status: 'satildi', exitDate: '2026-06-01', exitReason: 'Satış' },
    { ...b, id: 'o', tag: 'TR4', sex: 'disi', status: 'oldu', birthDate: '2026-03-01', motherId: 'm', exitDate: '2026-03-01' },
  ],
  health: [{ ...b, id: 'h', animalId: 'm', type: 'ilac', date: '2026-05-01', product: 'X', meatWithdrawalDays: 10 }],
  breedings: [{ ...b, id: 'br', eweId: 'm', date: '2025-10-05', method: 'dogal', pregnancyResult: 'gebe', lambingDate: '2026-03-01', lambCount: 2 }],
  stock: [],
  transactions: [{ ...b, id: 't', date: '2026-06-01', type: 'gelir', category: 'Hayvan satışı', amount: 5000, animalId: 's', party: 'Ali' }],
  groups: [],
}

describe('raporlar', () => {
  it('envanter yalnızca aktif hayvanları listeler', () => {
    const r = buildReport('envanter', data, '', '', '2026-12-08')
    expect(r.rows.map((x) => x[0])).toEqual(['TR1', 'TR2'])
    expect(r.rows[1][6]).toBe('TR1')
  })
  it('hareketler doğum, ölü doğum ve satışı içerir', () => {
    const r = buildReport('hareket', data, '2026-01-01', '2026-12-31', '2026-12-08')
    expect(r.rows.map((x) => `${x[1]}:${x[2]}`)).toEqual(['Doğum:TR2', 'Doğum:TR4', 'Satış:TR3'])
    expect(r.rows[1][7]).toBe('Ölü doğum')
    expect(r.rows[2][7]).toBe('Ali')
  })
  it('ilaç defteri bekleme bitişini yazar', () => {
    const r = buildReport('ilac', data, '2026-01-01', '2026-12-31', '2026-12-08')
    expect(r.rows[0]).toContain('11.05.2026')
  })
  it('kuzulama raporu doğum başı kuzu sayısını özetler', () => {
    const r = buildReport('kuzulama', data, '2026-01-01', '2026-12-31', '2026-12-08')
    expect(r.rows).toHaveLength(1)
    expect(r.note).toContain('2.00')
  })
})
