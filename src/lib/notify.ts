import type { Reminder } from './logic'
import { todayISO } from './logic'

const KEY = 'suru:bildirilen'

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

/**
 * Bugün ve gecikmiş hatırlatmalar için tarayıcı bildirimi gösterir.
 * Her hatırlatma günde en fazla bir kez bildirilir. Uygulama açıldığında çalışır;
 * uygulama kapalıyken bildirim (push/SMS) sunucu gerektirdiği için ikinci aşamada.
 */
export async function notifyDue(reminders: Reminder[]): Promise<void> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return
  const today = todayISO()
  let sent: Record<string, string> = {}
  try {
    sent = JSON.parse(localStorage.getItem(KEY) ?? '{}')
  } catch {
    sent = {}
  }
  const due = reminders.filter((r) => r.date <= today && sent[r.key] !== today)
  if (due.length === 0) return
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => undefined)
  const show = (title: string, body?: string) =>
    reg ? reg.showNotification(title, { body, tag: 'suru', icon: `${import.meta.env.BASE_URL}pwa-192.png` }) : new Notification(title, { body })
  if (due.length <= 3) {
    for (const r of due) await show(r.title, r.detail)
  } else {
    await show(`${due.length} hatırlatma var`, due.slice(0, 3).map((r) => r.title).join('\n'))
  }
  for (const r of due) sent[r.key] = today
  localStorage.setItem(KEY, JSON.stringify(sent))
}
