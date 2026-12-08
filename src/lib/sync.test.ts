// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Sunucunun bellek içi taklidi: records tablosu + sync_push (son yazan kazanır).
interface Rec { id: string; tbl: string; data: unknown; deleted: boolean; updated_at: string; seq: number; farm_id: string }
const server = { records: new Map<string, Rec>(), seq: 0 }

vi.mock('./supabase', () => {
  const query = () => {
    const f: { farm?: string; gt: number; limit: number } = { gt: 0, limit: 1000 }
    const q = {
      select: () => q,
      eq: (_c: string, v: string) => ((f.farm = v), q),
      gt: (_c: string, v: number) => ((f.gt = v), q),
      order: () => q,
      limit: (n: number) => {
        f.limit = n
        const data = [...server.records.values()].filter((r) => r.farm_id === f.farm && r.seq > f.gt).sort((a, b) => a.seq - b.seq).slice(0, n)
        return Promise.resolve({ data: structuredClone(data), error: null })
      },
    }
    return q
  }
  return {
    supabase: {
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      from: () => query(),
      rpc: async (_name: string, args: { p_farm: string; p_rows: Rec[] }) => {
        for (const r of args.p_rows) {
          const cur = server.records.get(r.id)
          if (cur && cur.updated_at >= r.updated_at) continue
          server.records.set(r.id, { ...structuredClone(r), farm_id: args.p_farm, seq: ++server.seq })
        }
        return { data: args.p_rows.length, error: null }
      },
    },
  }
})

const { db, remove, stamp } = await import('./db')
const sync = await import('./sync')
import type { Animal } from './types'

function remoteWrite(r: Omit<Rec, 'seq' | 'farm_id'>) {
  server.records.set(r.id, { ...r, farm_id: 'F', seq: ++server.seq })
}

beforeEach(async () => {
  server.records.clear()
  server.seq = 0
  localStorage.clear()
  await Promise.all(db.tables.map((t) => t.clear()))
  sync.setFarm({ id: 'F', name: 'Test' })
})

describe('senkron', () => {
  it('yerel kayıtları gönderir, silinenleri işaretler', async () => {
    const a = stamp<Animal>({ tag: 'A1', sex: 'disi', status: 'aktif' })
    const b = stamp<Animal>({ tag: 'A2', sex: 'erkek', status: 'aktif' })
    await db.animals.bulkAdd([a, b])
    await sync.syncNow()
    expect(sync.getStatus().error).toBeUndefined()
    expect(server.records.size).toBe(2)
    await new Promise((r) => setTimeout(r, 5))
    await remove('animals', b.id)
    await sync.syncNow()
    expect(server.records.get(b.id)?.deleted).toBe(true)
    expect(server.records.get(a.id)?.deleted).toBe(false)
    expect(sync.getStatus().state).toBe('tamam')
  })

  it('sunucudaki değişiklikleri çeker ve silmeleri uygular', async () => {
    const id = crypto.randomUUID()
    const t1 = '2026-12-08T10:00:00.000Z'
    remoteWrite({ id, tbl: 'animals', data: { id, tag: 'UZAK', sex: 'disi', status: 'aktif', createdAt: t1, updatedAt: t1 }, deleted: false, updated_at: t1 })
    await sync.syncNow()
    expect((await db.animals.get(id))?.tag).toBe('UZAK')
    remoteWrite({ id, tbl: 'animals', data: null, deleted: true, updated_at: '2026-12-08T11:00:00.000Z' })
    await sync.syncNow()
    expect(await db.animals.get(id)).toBeUndefined()
  })

  it('yerel kayıt daha yeniyse uzaktakini yazmaz', async () => {
    const local = stamp<Animal>({ tag: 'YEREL', sex: 'disi', status: 'aktif' })
    await db.animals.add(local)
    const old = '2020-01-01T00:00:00.000Z'
    remoteWrite({ id: local.id, tbl: 'animals', data: { ...local, tag: 'ESKI', updatedAt: old }, deleted: false, updated_at: old })
    await sync.syncNow()
    expect((await db.animals.get(local.id))?.tag).toBe('YEREL')
    expect((server.records.get(local.id)?.data as Animal).tag).toBe('YEREL')
  })

  it('bilinmeyen tabloları atlar', async () => {
    remoteWrite({ id: crypto.randomUUID(), tbl: 'gelecekTablo', data: { x: 1 }, deleted: false, updated_at: '2026-12-08T10:00:00.000Z' })
    await sync.syncNow()
    expect(sync.getStatus().state).toBe('tamam')
  })
})
