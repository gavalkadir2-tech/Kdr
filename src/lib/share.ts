import { ageText, formatDate, type Reminder, type Withdrawal } from './logic'
import type { Animal, HealthEvent } from './types'

export function whatsappUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** WhatsApp'ı açar (telefonda uygulama, bilgisayarda WhatsApp Web). */
export function shareWhatsApp(text: string) {
  window.open(whatsappUrl(text), '_blank', 'noopener')
}

const SEX = { disi: 'Dişi', erkek: 'Erkek' } as const

export function animalText(a: Animal, o: { mother?: Animal; father?: Animal; lastKg?: number; withdrawal: Withdrawal; lastHealth?: HealthEvent[]; group?: string; today: string }): string {
  const lines = [
    `🐑 *${a.tag}*${a.name ? ` (${a.name})` : ''}`,
    [SEX[a.sex], a.breed, a.birthDate ? `${ageText(a.birthDate, o.today)} (${formatDate(a.birthDate)})` : undefined].filter(Boolean).join(' · '),
  ]
  if (o.group) lines.push(`Grup: ${o.group}`)
  if (o.mother || o.father) lines.push(`Ana: ${o.mother?.tag ?? '-'} · Baba: ${o.father?.tag ?? '-'}`)
  if (o.lastKg) lines.push(`Son ağırlık: ${o.lastKg} kg`)
  if (o.withdrawal.milkUntil) lines.push(`⚠️ Süt bekleme: ${formatDate(o.withdrawal.milkUntil)}'e kadar`)
  if (o.withdrawal.meatUntil) lines.push(`⚠️ Et bekleme: ${formatDate(o.withdrawal.meatUntil)}'e kadar`)
  if (o.lastHealth?.length) {
    lines.push('Son uygulamalar:')
    for (const h of o.lastHealth.slice(0, 3)) lines.push(`• ${formatDate(h.date)} ${h.product ?? h.type}${h.dose ? ` (${h.dose})` : ''}`)
  }
  if (a.status !== 'aktif') lines.push(`Durum: ${a.status === 'oldu' ? 'Öldü' : 'Satıldı'}${a.exitDate ? ` (${formatDate(a.exitDate)})` : ''}`)
  return lines.join('\n')
}

export function tasksText(reminders: Reminder[], today: string, farm?: string): string {
  const due = reminders.filter((r) => r.date <= today)
  const soon = reminders.filter((r) => r.date > today)
  const lines = [`📋 *${farm ? `${farm} · ` : ''}${formatDate(today)} işleri*`]
  if (!due.length) lines.push('Bugün için iş yok.')
  for (const r of due) lines.push(`${r.overdue ? '❗' : '•'} ${r.title}${r.overdue ? ` (gecikti, ${formatDate(r.date)})` : ''}`)
  if (soon.length) {
    lines.push('', '*Yaklaşanlar:*')
    for (const r of soon.slice(0, 10)) lines.push(`• ${formatDate(r.date)} ${r.title}`)
    if (soon.length > 10) lines.push(`+${soon.length - 10} iş daha`)
  }
  return lines.join('\n')
}
