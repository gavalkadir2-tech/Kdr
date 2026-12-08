import { supabase } from './supabase'
import { getFarm } from './sync'

const FN = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://bwaxbfdsxcllpyvghtbk.supabase.co'}/functions/v1/reminders`

function b64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Uygulama kapalıyken de her sabah 07:00'de bugünün işlerini telefona bildirim olarak gönderir. */
export async function enablePush(): Promise<void> {
  const farm = getFarm()
  if (!farm) throw new Error('Önce bir çiftliğe bağlanın.')
  if (!pushSupported()) throw new Error('Bu tarayıcı anlık bildirimleri desteklemiyor. iPhone\'da önce uygulamayı ana ekrana ekleyin.')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Bildirim izni verilmedi.')
  const reg = await navigator.serviceWorker.ready
  const { publicKey } = await (await fetch(`${FN}?vapid=1`)).json()
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) }))
  const j = sub.toJSON()
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint: sub.endpoint, farm_id: farm.id, p256dh: j.keys!.p256dh, auth: j.keys!.auth,
  })
  if (error) throw error
}

export async function disablePush(): Promise<void> {
  const sub = await currentPushSubscription()
  if (!sub) return
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
}
