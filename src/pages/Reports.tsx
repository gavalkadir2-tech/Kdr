import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Field } from '../components/ui'
import { db } from '../lib/db'
import { todayISO } from '../lib/logic'
import { buildReport, d, downloadXlsx, REPORTS, type ReportKind } from '../lib/reports'
import { getFarm } from '../lib/sync'

export default function Reports() {
  const today = todayISO()
  const [kind, setKind] = useState<ReportKind>('envanter')
  const [from, setFrom] = useState(`${today.slice(0, 4)}-01-01`)
  const [to, setTo] = useState(today)
  const [busy, setBusy] = useState(false)
  const data = useLiveQuery(async () => ({
    animals: await db.animals.toArray(),
    health: await db.health.toArray(),
    breedings: await db.breedings.toArray(),
    stock: await db.stock.toArray(),
    transactions: await db.transactions.toArray(),
    groups: await db.groups.toArray(),
  }))
  const def = REPORTS.find((r) => r.kind === kind)!
  const report = data ? buildReport(kind, data, from, to, today) : undefined
  const farm = getFarm()?.name

  return (
    <div className="stack">
      <section className="card stack no-print">
        <Field label="Rapor">
          <select value={kind} onChange={(e) => setKind(e.target.value as ReportKind)}>
            {REPORTS.map((r) => <option key={r.kind} value={r.kind}>{r.label}</option>)}
          </select>
        </Field>
        {def.dated && (
          <div className="grid2">
            <Field label="Başlangıç"><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Bitiş"><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
        )}
        <div className="actions left">
          <button type="button" className="btn" disabled={!report || busy} onClick={async () => {
            setBusy(true)
            try { await downloadXlsx(report!, `${report!.title.replaceAll(' ', '-').toLocaleLowerCase('tr')}-${today}.xlsx`) } finally { setBusy(false) }
          }}>Excel indir</button>
          <button type="button" className="btn ghost" onClick={() => window.print()}>Yazdır / PDF kaydet</button>
        </div>
        <p className="hint">PDF için yazdır penceresinde hedef olarak "PDF olarak kaydet"i seçin.</p>
      </section>

      {report && (
        <section className="card report">
          <div className="print-only">
            <h1>{report.title}</h1>
            <p>{farm ? `${farm} · ` : ''}{def.dated ? `${d(from)} – ${d(to)}` : `Tarih: ${d(today)}`}</p>
          </div>
          <h2 className="no-print">{report.title} ({report.rows.length} satır)</h2>
          {report.note && <p className="hint">{report.note}</p>}
          <div className="table-wrap">
            <table>
              <thead><tr>{report.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>
                {report.rows.map((r, i) => (
                  <tr key={i}>{r.map((v, j) => <td key={j} className={typeof v === 'number' ? 'num' : ''}>{typeof v === 'number' ? v.toLocaleString('tr-TR') : v}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.rows.length === 0 && <p className="empty">Bu dönemde kayıt yok.</p>}
        </section>
      )}
    </div>
  )
}
