import { describe, expect, it } from 'vitest'
import { findByTag } from './find'
import type { Animal } from './types'

const a = (id: string, tag: string, name?: string): Animal => ({ id, tag, name, sex: 'disi', status: 'aktif', createdAt: '', updatedAt: '' })
const list = [a('1', 'TR 06 0012345'), a('2', 'TR 06 0099345'), a('3', 'TR 34 0000777', 'Pamuk')]

describe('küpe arama', () => {
  it('boşluk ve harf farkını yok sayarak tam eşleşir', () => {
    expect(findByTag(list, 'tr060012345').map((x) => x.id)).toEqual(['1'])
  })
  it('son hanelerle bulur', () => {
    expect(findByTag(list, '345').map((x) => x.id)).toEqual(['1', '2'])
    expect(findByTag(list, '12345').map((x) => x.id)).toEqual(['1'])
  })
  it('adla bulur', () => {
    expect(findByTag(list, 'pamuk').map((x) => x.id)).toEqual(['3'])
  })
})
