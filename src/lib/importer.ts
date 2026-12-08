import { normTag } from './find'
import type { Animal, Group, Sex } from './types'

export type RawCell = string | number | boolean | Date | null | undefined

export interface ImportRow {
  line: number // Excel satır no (başlık 1)
  tag: string
  name?: string
  breed?: string
  sex?: Sex
  birthDate?: string
  motherTag?: string
  fatherTag?: string
  birthWeight?: number
  group?: string
  notes?: string
  errors: string[]
  warnings: string[]
}

type Key = 'tag' | 'name' | 'breed' | 'sex' | 'birthDate' | 'motherTag' | 'fatherTag' | 'birthWeight' | 'group' | 'notes'

// Başlıklar küçük harf, Türkçe karakterler sadeleştirilerek eşleşir.
const HEADERS: Record<Key, string[]> = {
  tag: ['kupe', 'kupe no', 'kupe numarasi', 'kulak no', 'kulak numarasi', 'kupeno', 'tag', 'numara', 'no'],
  name: ['ad', 'adi', 'isim', 'name'],
  breed: ['irk', 'cins', 'irki', 'cinsi', 'breed'],
  sex: ['cinsiyet', 'cinsiyeti', 'sex', 'disi/erkek'],
  birthDate: ['dogum', 'dogum tarihi', 'd.tarihi', 'dogum t.', 'birth'],
  motherTag: ['ana', 'anne', 'ana kupe', 'anne kupe', 'ana kupe no', 'anne kupe no', 'ana no'],
  fatherTag: ['baba', 'baba kupe', 'baba kupe no', 'koc', 'baba no'],
  birthWeight: ['dogum agirligi', 'dogum kg', 'agirlik', 'kg'],
  group: ['grup', 'bolum', 'suru'],
  notes: ['not', 'notlar', 'aciklama'],
}

export function simplify(s: string): string {
  return s.toLocaleLowerCase('tr').trim()
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .replace(/[:*]/g, '').replace(/\s+/g, ' ')
}

export function mapHeaders(header: RawCell[]): Partial<Record<Key, number>> {
  const out: Partial<Record<Key, number>> = {}
  header.forEach((h, i) => {
    const s = simplify(String(h ?? ''))
    for (const [key, names] of Object.entries(HEADERS) as [Key, string[]][]) {
      if (out[key] === undefined && names.includes(s)) out[key] = i
    }
  })
  return out
}

function str(v: RawCell): string | undefined {
  if (v === null || v === undefined) return undefined
  const s = (v instanceof Date ? v.toISOString().slice(0, 10) : String(v)).trim()
  return s === '' ? undefined : s
}

export function parseSex(v: RawCell): Sex | undefined {
  const s = simplify(String(v ?? ''))
  if (!s) return undefined
  if (['d', 'disi', 'k', 'kadin', 'koyun', 'kuzu disi', 'f', 'female', 'diş', 'dişi'].includes(s) || s.startsWith('dis')) return 'disi'
  if (['e', 'erkek', 'koc', 'koç', 'm', 'male', 'toklu erkek'].includes(s) || s.startsWith('erk') || s.startsWith('koc')) return 'erkek'
  return undefined
}

/** Tarih: Excel tarihi, 15.03.2024, 15/03/2024, 2024-03-15 ya da yalnız yıl (2022 → 2022-01-01). */
export function parseDate(v: RawCell): string | undefined | null {
  if (v === null || v === undefined || v === '') return undefined
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10)
  if (typeof v === 'number') {
    if (v > 1900 && v < 2100 && Number.isInteger(v)) return `${v}-01-01`
    if (v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + v * 86_400_000).toISOString().slice(0, 10)
    return null
  }
  const s = String(v).trim()
  let m = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/)
  if (m) return valid(+m[3], +m[2], +m[1])
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return valid(+m[1], +m[2], +m[3])
  m = s.match(/^(\d{4})$/)
  if (m) return `${m[1]}-01-01`
  return null
}

function valid(y: number, mo: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, mo - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null
  return dt.toISOString().slice(0, 10)
}

function num(v: RawCell): number | undefined | null {
  if (v === null || v === undefined || v === '') return undefined
  const n = typeof v === 'number' ? v : Number(String(v).replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Excel satırlarını doğrular; mevcut sürü ve dosya içi tekrarları kontrol eder. */
export function parseRows(rows: RawCell[][], existing: Animal[]): { rows: ImportRow[]; missingTag: boolean } {
  const headerIdx = rows.findIndex((r) => Object.keys(mapHeaders(r)).includes('tag'))
  if (headerIdx < 0) return { rows: [], missingTag: true }
  const cols = mapHeaders(rows[headerIdx])
  const get = (r: RawCell[], k: Key) => (cols[k] === undefined ? undefined : r[cols[k]!])
  const existingTags = new Set(existing.map((a) => normTag(a.tag)))
  const seen = new Map<string, number>()
  const out: ImportRow[] = []
  rows.slice(headerIdx + 1).forEach((r, i) => {
    if (r.every((c) => str(c) === undefined)) return
    const line = headerIdx + i + 2
    const errors: string[] = []
    const warnings: string[] = []
    const tag = (str(get(r, 'tag')) ?? '').toLocaleUpperCase('tr')
    if (!tag) errors.push('Küpe no boş')
    const n = normTag(tag)
    if (tag && existingTags.has(n)) errors.push('Bu küpe zaten kayıtlı')
    if (tag && seen.has(n)) errors.push(`Dosyada tekrar (satır ${seen.get(n)})`)
    if (tag) seen.set(n, line)
    const sexRaw = get(r, 'sex')
    const sex = parseSex(sexRaw)
    if (!sex) errors.push(str(sexRaw) ? `Cinsiyet anlaşılamadı: "${str(sexRaw)}"` : 'Cinsiyet boş')
    const bd = parseDate(get(r, 'birthDate'))
    if (bd === null) warnings.push(`Doğum tarihi okunamadı: "${str(get(r, 'birthDate'))}"`)
    const bw = num(get(r, 'birthWeight'))
    if (bw === null) warnings.push('Doğum ağırlığı sayı değil')
    out.push({
      line, tag, sex, errors, warnings,
      name: str(get(r, 'name')), breed: str(get(r, 'breed')), birthDate: bd ?? undefined,
      motherTag: str(get(r, 'motherTag'))?.toLocaleUpperCase('tr'), fatherTag: str(get(r, 'fatherTag'))?.toLocaleUpperCase('tr'),
      birthWeight: bw ?? undefined, group: str(get(r, 'group')), notes: str(get(r, 'notes')),
    })
  })
  // Ana/baba küpeleri mevcut sürüde ya da dosyada olmalı.
  const allTags = new Map<string, Sex | undefined>([...existing.map((a) => [normTag(a.tag), a.sex] as const), ...out.map((r) => [normTag(r.tag), r.sex] as const)])
  for (const r of out) {
    for (const [t, want, label] of [[r.motherTag, 'disi', 'Ana'], [r.fatherTag, 'erkek', 'Baba']] as const) {
      if (!t) continue
      if (!allTags.has(normTag(t))) r.warnings.push(`${label} ${t} bulunamadı, bağlanmayacak`)
      else if (allTags.get(normTag(t)) !== want) r.warnings.push(`${label} ${t} ${want === 'disi' ? 'dişi' : 'erkek'} değil`)
    }
  }
  return { rows: out, missingTag: false }
}

/** Geçerli satırlardan hayvan kayıtlarını ve gerekirse yeni grupları üretir. */
export function buildAnimals(rows: ImportRow[], existing: Animal[], groups: Group[], make: <T>(d: object) => T): { animals: Animal[]; newGroups: Group[] } {
  const ok = rows.filter((r) => r.errors.length === 0)
  const groupByName = new Map(groups.map((g) => [simplify(g.name), g]))
  const newGroups: Group[] = []
  const groupId = (name?: string) => {
    if (!name) return undefined
    let g = groupByName.get(simplify(name))
    if (!g) {
      g = make<Group>({ name })
      groupByName.set(simplify(name), g)
      newGroups.push(g)
    }
    return g.id
  }
  const animals = ok.map((r) => make<Animal>({
    tag: r.tag, name: r.name, breed: r.breed, sex: r.sex!, birthDate: r.birthDate, birthWeight: r.birthWeight,
    status: 'aktif', notes: r.notes, groupId: groupId(r.group),
  }))
  const byTag = new Map<string, Animal>([...existing, ...animals].map((a) => [normTag(a.tag), a]))
  ok.forEach((r, i) => {
    const m = r.motherTag ? byTag.get(normTag(r.motherTag)) : undefined
    const f = r.fatherTag ? byTag.get(normTag(r.fatherTag)) : undefined
    if (m?.sex === 'disi') animals[i].motherId = m.id
    if (f?.sex === 'erkek') animals[i].fatherId = f.id
  })
  return { animals, newGroups }
}

export const TEMPLATE_HEADERS = ['Küpe no', 'Ad', 'Irk', 'Cinsiyet', 'Doğum tarihi', 'Ana küpe', 'Baba küpe', 'Doğum ağırlığı', 'Grup', 'Not']
export const TEMPLATE_EXAMPLE = ['TR 06 0012345', 'Pamuk', 'Akkaraman', 'Dişi', '15.03.2023', '', '', '4,2', 'Sağmallar', '']
