import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { db, stamp } from '../lib/db'
import { buildAnimals, parseRows, TEMPLATE_EXAMPLE, TEMPLATE_HEADERS, type ImportRow, type RawCell } from '../lib/importer'
import { formatDate } from '../lib/logic'
import type { Base } from '../lib/types'

async function readFile(file: File): Promise<RawCell[][]> {
  if (/\.csv$/i.test(file.name) || file.type === 'text/csv') {
    const text = await file.text()
    const sep = (text.split('\n')[0].match(/;/g)?.length ?? 0) > (text.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ','
    return text.split(/\r?\n/).map((line) => line.split(sep).map((c) => c.replace(/^"|"$/g, '').trim()))
  }
  const { readSheet } = await import('read-excel-file/browser')
  return (await readSheet(file)) as RawCell[][]
}

async function downloadTemplate() {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  await writeXlsxFile([TEMPLATE_HEADERS.map((v) => ({ value: v, fontWeight: 'bold' as const })), TEMPLATE_EXAMPLE.map((v) => (v ? { value: v } : null))] as never, {
    columns: TEMPLATE_HEADERS.map(() => ({ width: 16 })),
  } as never).toFile('suru-hayvan-listesi-sablon.xlsx')
}

export default function Import() {
  const nav = useNavigate()
  const [rows, setRows] = useState<ImportRow[] | null>(null)
  const [fileName, setFileName] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const ok = rows?.filter((r) => r.errors.length === 0) ?? []
  const bad = rows?.filter((r) => r.errors.length > 0) ?? []

  async function onFile(file?: File) {
    if (!file) return
    setMsg('')
    setRows(null)
    setFileName(file.name)
    try {
      const raw = await readFile(file)
      const res = parseRows(raw, await db.animals.toArray())
      if (res.missingTag) setMsg('Dosyada "Küpe no" başlıklı bir sütun bulunamadı. Şablonu indirip ona göre doldurun.')
      else if (!res.rows.length) setMsg('Dosyada hayvan satırı bulunamadı.')
      else setRows(res.rows)
    } catch (e) {
      setMsg(`Dosya okunamadı: ${(e as Error).message}`)
    }
  }

  async function save() {
    setBusy(true)
    try {
      const make = <T,>(d: object) => stamp(d as Omit<Base, keyof Base>) as T
      const { animals, newGroups } = buildAnimals(rows!, await db.animals.toArray(), await db.groups.toArray(), make)
      await db.transaction('rw', db.animals, db.groups, async () => {
        await db.groups.bulkAdd(newGroups)
        await db.animals.bulkAdd(animals)
      })
      setMsg(`✓ ${animals.length} hayvan eklendi${newGroups.length ? `, ${newGroups.length} yeni grup açıldı` : ''}.`)
      setRows(null)
      setTimeout(() => nav('/hayvanlar'), 1200)
    } catch (e) {
      setMsg(`Kaydedilemedi: ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2>Excel'den hayvan yükle</h2>
        <p>Elinizdeki listeyi (.xlsx veya .csv) seçin. Gerekli sütunlar: <b>Küpe no</b> ve <b>Cinsiyet</b> (D/E, dişi/erkek, koyun/koç). İsteğe bağlı: Ad, Irk, Doğum tarihi, Ana küpe, Baba küpe, Doğum ağırlığı, Grup, Not.</p>
        <div className="actions left">
          <label className="btn">
            Dosya seç
            <input type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <button type="button" className="btn ghost" onClick={() => void downloadTemplate()}>Boş şablon indir</button>
        </div>
        {msg && <p className={msg.startsWith('✓') ? 'pos' : 'danger'}>{msg}</p>}
      </section>

      {rows && (
        <section className="card stack">
          <h2>{fileName}</h2>
          <p><b className="pos">{ok.length} hayvan eklenecek</b>{bad.length ? <> · <b className="danger">{bad.length} satır atlanacak</b></> : null}</p>
          <div className="actions left">
            <button type="button" className="btn" disabled={!ok.length || busy} onClick={() => void save()}>{ok.length} hayvanı ekle</button>
            <button type="button" className="btn ghost" onClick={() => setRows(null)}>Vazgeç</button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Satır</th><th>Küpe</th><th>Cins.</th><th>Doğum</th><th>Irk</th><th>Ana</th><th>Baba</th><th>Grup</th><th>Durum</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.line} className={r.errors.length ? 'row-bad' : r.warnings.length ? 'row-warn' : ''}>
                    <td className="num">{r.line}</td><td>{r.tag}</td><td>{r.sex === 'disi' ? 'D' : r.sex === 'erkek' ? 'E' : ''}</td>
                    <td>{r.birthDate ? formatDate(r.birthDate) : ''}</td><td>{r.breed}</td><td>{r.motherTag}</td><td>{r.fatherTag}</td><td>{r.group}</td>
                    <td className="wrap">{[...r.errors, ...r.warnings].join('; ') || '✓'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
