import { db, TABLES, type TableName } from './db'
import { supabase } from './supabase'

/**
 * Cihaz-öncelikli senkron. Yerel veritabanı her zaman asıl kaynaktır; bağlantı olduğunda:
 *  1. Son gönderimden beri değişen kayıtlar (updatedAt) ve silinenler (tombstones) sunucuya gider.
 *  2. Sunucudaki yeni değişiklikler (seq sırasıyla) çekilip yerele uygulanır.
 * Çakışmada son değiştiren kazanır (updatedAt).
 */

const K_FARM = 'suru:farmId'
const K_FARM_NAME = 'suru:farmName'
const K_PUSH = 'suru:lastPushAt'
const K_SEQ = 'suru:lastSeq'
const K_LAST = 'suru:lastSyncAt'

export type SyncState = 'kapali' | 'cevrimdisi' | 'esitleniyor' | 'tamam' | 'hata'
export interface SyncStatus {
  state: SyncState
  lastSyncAt?: string
  error?: string
  farmId?: string
  farmName?: string
}

let status: SyncStatus = { state: 'kapali' }
const listeners = new Set<(s: SyncStatus) => void>()
function setStatus(s: Partial<SyncStatus>) {
  status = { ...status, ...s, farmId: getFarm()?.id, farmName: getFarm()?.name, lastSyncAt: localStorage.getItem(K_LAST) ?? undefined }
  listeners.forEach((l) => l(status))
}
export function getStatus() {
  return status
}
export function onStatus(l: (s: SyncStatus) => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function getFarm(): { id: string; name: string } | undefined {
  const id = localStorage.getItem(K_FARM)
  return id ? { id, name: localStorage.getItem(K_FARM_NAME) ?? '' } : undefined
}

export function setFarm(farm?: { id: string; name: string }) {
  if (farm) {
    localStorage.setItem(K_FARM, farm.id)
    localStorage.setItem(K_FARM_NAME, farm.name)
  } else {
    localStorage.removeItem(K_FARM)
    localStorage.removeItem(K_FARM_NAME)
  }
  // Yeni çiftlik: yerel her şeyi gönder, sunucudakini baştan çek.
  localStorage.removeItem(K_PUSH)
  localStorage.removeItem(K_SEQ)
  setStatus({})
}

interface PushRow {
  id: string
  tbl: string
  data: unknown
  deleted: boolean
  updated_at: string
}

async function collectChanges(since: string): Promise<PushRow[]> {
  const rows: PushRow[] = []
  for (const t of TABLES) {
    const changed = await db.table(t).where('updatedAt').above(since).toArray()
    for (const r of changed) rows.push({ id: r.id, tbl: t, data: r, deleted: false, updated_at: r.updatedAt })
  }
  const dead = await db.tombstones.where('deletedAt').above(since).toArray()
  for (const d of dead) rows.push({ id: d.id, tbl: d.tbl, data: null, deleted: true, updated_at: d.deletedAt })
  return rows
}

let running: Promise<void> | null = null

export function syncNow(): Promise<void> {
  if (!running) running = doSync().finally(() => (running = null))
  return running
}

async function doSync(): Promise<void> {
  const farm = getFarm()
  const { data: sess } = await supabase.auth.getSession()
  if (!farm || !sess.session) return setStatus({ state: 'kapali' })
  if (!navigator.onLine) return setStatus({ state: 'cevrimdisi' })
  setStatus({ state: 'esitleniyor', error: undefined })
  try {
    // 1) Gönder
    const startedAt = new Date().toISOString()
    const since = localStorage.getItem(K_PUSH) ?? ''
    const rows = await collectChanges(since)
    for (let i = 0; i < rows.length; i += 500) {
      const { error } = await supabase.rpc('sync_push', { p_farm: farm.id, p_rows: rows.slice(i, i + 500) })
      if (error) throw error
    }
    localStorage.setItem(K_PUSH, startedAt)

    // 2) Çek
    let seq = Number(localStorage.getItem(K_SEQ) ?? 0)
    for (;;) {
      const { data, error } = await supabase
        .from('records')
        .select('id, tbl, data, deleted, updated_at, seq')
        .eq('farm_id', farm.id)
        .gt('seq', seq)
        .order('seq')
        .limit(1000)
      if (error) throw error
      if (!data.length) break
      await applyRemote(data as (PushRow & { seq: number })[])
      seq = Number(data[data.length - 1].seq)
      localStorage.setItem(K_SEQ, String(seq))
      if (data.length < 1000) break
    }
    localStorage.setItem(K_LAST, new Date().toISOString())
    setStatus({ state: 'tamam' })
  } catch (e) {
    setStatus({ state: 'hata', error: (e as Error).message })
  }
}

async function applyRemote(rows: PushRow[]) {
  const known = new Set<string>(TABLES)
  await db.transaction('rw', [...TABLES.map((t) => db.table(t)), db.tombstones], async () => {
    for (const r of rows) {
      if (!known.has(r.tbl)) continue // daha yeni bir sürümün tablosu: atla
      const table = db.table(r.tbl as TableName)
      const local = await table.get(r.id)
      if (local && local.updatedAt > r.updated_at) continue // yerel daha yeni
      if (r.deleted) {
        if (local) await table.delete(r.id)
      } else {
        await table.put(r.data)
        await db.tombstones.delete(r.id)
      }
    }
  })
}

/** Uygulama açıkken düzenli senkron: başlangıçta, bağlantı gelince, sekmeye dönünce ve her 30 sn'de. */
export function startAutoSync() {
  void syncNow()
  window.addEventListener('online', () => void syncNow())
  window.addEventListener('offline', () => setStatus({ state: 'cevrimdisi' }))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  setInterval(() => void syncNow(), 30_000)
  // Geri çağırım içinde auth çağrısı kilitlenmeye yol açabildiği için ertelenir.
  supabase.auth.onAuthStateChange(() => setTimeout(() => void syncNow(), 0))
}
