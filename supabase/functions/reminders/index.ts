// Günlük hatırlatma gönderimi: her çiftliğin bugünkü ve gecikmiş işlerini web push ile üyelerin telefonlarına yollar.
// GET  ?vapid        -> VAPID public key (ilk çağrıda anahtarlar sunucuda üretilir ve saklanır)
// POST (x-cron-secret) -> tüm çiftlikler için hatırlatmaları gönder (pg_cron her sabah çağırır)
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'
import { computeReminders, todayISO } from './logic.ts'
import type { Animal, Breeding, Grazing, HealthEvent, HeatRecord, Pasture, StockItem } from './types.ts'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-cron-secret, authorization, apikey' }

async function getConfig(k: string): Promise<string | null> {
  const { data, error } = await admin.rpc('srv_get_config', { k })
  if (error) throw error
  return data
}

async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  let pub = await getConfig('vapid_public')
  if (!pub) {
    const k = webpush.generateVAPIDKeys()
    // "do nothing" çakışmada: aynı anda iki istek gelirse ilk yazılan kalır.
    await admin.rpc('srv_set_config', { k: 'vapid_public', v: k.publicKey })
    await admin.rpc('srv_set_config', { k: 'vapid_private', v: k.privateKey })
    pub = await getConfig('vapid_public')
  }
  return { publicKey: pub!, privateKey: (await getConfig('vapid_private'))! }
}

/** Türkiye saatine göre bugünün tarihi. */
function todayTR(): string {
  return todayISO(new Date(Date.now() + 3 * 3600_000 + new Date().getTimezoneOffset() * 60_000))
}

async function runDaily(): Promise<Record<string, number>> {
  const keys = await vapidKeys()
  webpush.setVapidDetails('mailto:bildirim@suru.app', keys.publicKey, keys.privateKey)
  const { data: subs, error } = await admin.from('push_subscriptions').select('*')
  if (error) throw error
  const farms = [...new Set((subs ?? []).map((s) => s.farm_id as string))]
  const today = todayTR()
  let sent = 0, failed = 0, removed = 0
  for (const farmId of farms) {
    const rows: { tbl: string; data: unknown }[] = []
    for (let from = 0; ; from += 1000) {
      const { data, error } = await admin.from('records').select('tbl, data')
        .eq('farm_id', farmId).eq('deleted', false).in('tbl', ['animals', 'health', 'breedings', 'stock', 'pastures', 'grazings', 'heats'])
        .range(from, from + 999)
      if (error) throw error
      rows.push(...(data ?? []))
      if (!data || data.length < 1000) break
    }
    const pick = <T>(t: string) => rows.filter((r) => r.tbl === t).map((r) => r.data as T)
    const due = computeReminders({
      animals: pick<Animal>('animals'), health: pick<HealthEvent>('health'),
      breedings: pick<Breeding>('breedings'), stock: pick<StockItem>('stock'),
      pastures: pick<Pasture>('pastures'), grazings: pick<Grazing>('grazings'), heats: pick<HeatRecord>('heats'), today, windowDays: 0,
    }).filter((r) => r.date <= today)
    if (!due.length) continue
    const payload = JSON.stringify({
      title: due.length === 1 ? due[0].title : `Bugün ${due.length} iş var`,
      body: due.slice(0, 4).map((r) => `• ${r.title}`).join('\n') + (due.length > 4 ? `\n+${due.length - 4} daha` : ''),
      url: './#/',
    })
    for (const s of subs!.filter((s) => s.farm_id === farmId)) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600 })
        sent++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) {
          await admin.from('push_subscriptions').delete().eq('endpoint', s.endpoint)
          removed++
        } else failed++
      }
    }
  }
  return { farms: farms.length, sent, failed, removed }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors })
  try {
    const url = new URL(req.url)
    if (req.method === 'GET' && url.searchParams.has('vapid')) {
      return Response.json({ publicKey: (await vapidKeys()).publicKey }, { headers: cors })
    }
    if (req.method === 'POST') {
      const secret = await getConfig('cron_secret')
      if (!secret || req.headers.get('x-cron-secret') !== secret) return new Response('yetkisiz', { status: 401, headers: cors })
      return Response.json(await runDaily(), { headers: cors })
    }
    return new Response('bulunamadı', { status: 404, headers: cors })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500, headers: cors })
  }
})
