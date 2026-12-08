import { describe, expect, it } from 'vitest'
import { animalText, tasksText, whatsappUrl } from './share'
import type { Reminder } from './logic'

describe('WhatsApp paylaşımı', () => {
  it('hayvan kartı metni', () => {
    const t = animalText(
      { id: 'a', tag: 'TR1', name: 'Pamuk', sex: 'disi', breed: 'Akkaraman', birthDate: '2023-06-08', status: 'aktif', createdAt: '', updatedAt: '' },
      { today: '2026-12-08', withdrawal: { meatUntil: '2026-12-20' }, lastKg: 55, group: 'Sağmallar' },
    )
    expect(t).toBe('🐑 *TR1* (Pamuk)\nDişi · Akkaraman · 3 yaş 6 ay (08.06.2023)\nGrup: Sağmallar\nSon ağırlık: 55 kg\n⚠️ Et bekleme: 20.12.2026\'e kadar')
  })
  it('günlük iş listesi', () => {
    const r = (date: string, title: string, overdue = false): Reminder => ({ key: title, kind: 'asi', date, title, overdue })
    const t = tasksText([r('2026-12-05', 'A', true), r('2026-12-08', 'B'), r('2026-12-10', 'C')], '2026-12-08', 'Çiftlik')
    expect(t).toBe('📋 *Çiftlik · 08.12.2026 işleri*\n❗ A (gecikti, 05.12.2026)\n• B\n\n*Yaklaşanlar:*\n• 10.12.2026 C')
  })
  it('bağlantıyı kodlar', () => {
    expect(whatsappUrl('a b&ç')).toBe('https://wa.me/?text=a%20b%26%C3%A7')
  })
})
