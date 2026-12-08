import { describe, expect, it } from 'vitest'
import { buildAnimals, mapHeaders, parseDate, parseRows, parseSex } from './importer'
import type { Animal } from './types'

const existing: Animal[] = [{ id: 'k1', tag: 'TR 01 KOC', sex: 'erkek', status: 'aktif', createdAt: '', updatedAt: '' }]
let n = 0
const make = <T,>(d: object) => ({ ...d, id: `id${++n}`, createdAt: '', updatedAt: '' }) as T

describe('Excel içe aktarma', () => {
  it('Türkçe başlıkları eşler', () => {
    expect(mapHeaders(['KÜPE NO', 'Irkı', 'Cinsiyeti', 'Doğum Tarihi', 'Anne küpe'])).toEqual({ tag: 0, breed: 1, sex: 2, birthDate: 3, motherTag: 4 })
  })
  it('cinsiyet ve tarihleri anlar', () => {
    expect(['D', 'dişi', 'Koyun', 'E', 'Koç', 'erkek', 'x'].map(parseSex)).toEqual(['disi', 'disi', 'disi', 'erkek', 'erkek', 'erkek', undefined])
    expect(parseDate('15.03.2023')).toBe('2023-03-15')
    expect(parseDate('5/3/2023')).toBe('2023-03-05')
    expect(parseDate(2022)).toBe('2022-01-01')
    expect(parseDate(45000)).toBe('2023-03-15')
    expect(parseDate(new Date(Date.UTC(2024, 0, 2)))).toBe('2024-01-02')
    expect(parseDate('31.02.2023')).toBeNull()
    expect(parseDate('')).toBeUndefined()
  })
  it('hataları ve uyarıları satır bazında verir, ana-babayı bağlar', () => {
    const rows = [
      ['Sürü listesi'],
      ['Küpe no', 'Cinsiyet', 'Doğum tarihi', 'Ana küpe', 'Baba küpe', 'Grup'],
      ['TR 02 ANA', 'D', '2021', '', '', 'Sağmallar'],
      ['TR 02 KUZU', 'E', '10.03.2026', 'tr 02 ana', 'TR 01 KOC', 'Kuzular'],
      ['TR 01 KOC', 'E'],
      ['', 'D'],
      ['TR 03', '?', 'dün', 'YOK'],
      ['TR 02 ANA', 'D'],
      [null, null],
    ]
    const { rows: out } = parseRows(rows, existing)
    expect(out.map((r) => [r.line, r.errors.length, r.warnings.length])).toEqual([[3, 0, 0], [4, 0, 0], [5, 1, 0], [6, 1, 0], [7, 1, 2], [8, 1, 0]])
    expect(out[2].errors[0]).toContain('zaten kayıtlı')
    expect(out[5].errors[0]).toContain('satır 3')
    const { animals, newGroups } = buildAnimals(out, existing, [], make)
    expect(animals.map((a) => a.tag)).toEqual(['TR 02 ANA', 'TR 02 KUZU'])
    expect(animals[1].motherId).toBe(animals[0].id)
    expect(animals[1].fatherId).toBe('k1')
    expect(newGroups.map((g) => g.name)).toEqual(['Sağmallar', 'Kuzular'])
    expect(animals[0].groupId).toBe(newGroups[0].id)
  })
  it('küpe sütunu yoksa bildirir', () => {
    expect(parseRows([['Ad', 'Irk']], []).missingTag).toBe(true)
  })
})
