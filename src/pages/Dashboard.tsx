import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { QuickFind } from '../components/QuickFind'
import { Badge, Empty } from '../components/ui'
import { db } from '../lib/db'
import { shareWhatsApp, tasksText } from '../lib/share'
import { getFarm } from '../lib/sync'
import { useReminders } from '../lib/hooks'
import { dailyFeedCost, formatDate, formatMoney, todayISO, type ReminderKind } from '../lib/logic'

export const KIND_LABEL: Record<ReminderKind, string> = {
  asi: 'Aşı/İlaç',
  bekleme: 'Bekleme',
  gebelik: 'Gebelik',
  kuzulama: 'Kuzulama',
  stok: 'Stok',
  mera: 'Mera',
  kizginlik: 'Kızgınlık',
}
const KIND_TONE = { asi: 'blue', bekleme: 'amber', gebelik: 'green', kuzulama: 'green', stok: 'red', mera: 'amber', kizginlik: 'green' } as const

export default function Dashboard() {
  const reminders = useReminders()
  const stats = useLiveQuery(async () => {
    const active = await db.animals.where('status').equals('aktif').toArray()
    const stock = await db.stock.toArray()
    const today = todayISO()
    const pregnant = await db.breedings.filter((b) => b.pregnancyResult === 'gebe' && !b.lambingDate).count()
    const lambsThisYear = await db.animals.filter((a) => !!a.motherId && (a.birthDate ?? '') >= `${today.slice(0, 4)}-01-01`).count()
    return {
      total: active.length,
      ewes: active.filter((a) => a.sex === 'disi').length,
      rams: active.filter((a) => a.sex === 'erkek').length,
      pregnant,
      lambsThisYear,
      feed: dailyFeedCost(stock, active.length),
    }
  })
  const today = todayISO()

  return (
    <div className="stack">
      <QuickFind />
      <section className="tiles">
        <Link to="/hayvanlar" className="tile"><b>{stats?.total ?? '…'}</b><span>Aktif hayvan</span></Link>
        <div className="tile extra"><b>{stats ? `${stats.ewes} / ${stats.rams}` : '…'}</b><span>Dişi / Erkek</span></div>
        <Link to="/ureme" className="tile"><b>{stats?.pregnant ?? '…'}</b><span>Gebe koyun</span></Link>
        <div className="tile extra"><b>{stats?.lambsThisYear ?? '…'}</b><span>Bu yıl doğan kuzu</span></div>
        <Link to="/stok" className="tile wide extra">
          <b>{stats ? formatMoney(stats.feed.dailyTotal) : '…'}</b>
          <span>
            Günlük yem maliyeti{stats && stats.feed.headCount > 0 ? ` · baş başına ${formatMoney(stats.feed.perHead)}` : ''}
          </span>
        </Link>
      </section>

      <section className="card">
        <div className="row-top">
          <h2>Yaklaşan işler (14 gün)</h2>
          {reminders && reminders.length > 0 && (
            <button type="button" className="btn ghost small wa" onClick={() => shareWhatsApp(tasksText(reminders, today, getFarm()?.name))}>WhatsApp</button>
          )}
        </div>
        {!reminders ? null : reminders.length === 0 ? (
          <Empty>Yaklaşan hatırlatma yok.</Empty>
        ) : (
          <ul className="list">
            {reminders.map((r) => {
              const body = (
                <>
                  <div className="row-main">
                    <span>{r.title}</span>
                    {r.detail && <small>{r.detail}</small>}
                  </div>
                  <div className="row-side">
                    <Badge tone={KIND_TONE[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
                    <small className={r.overdue ? 'danger' : r.date === today ? 'warn' : ''}>
                      {r.overdue ? `Gecikti · ${formatDate(r.date)}` : r.date === today ? 'Bugün' : formatDate(r.date)}
                    </small>
                  </div>
                </>
              )
              return (
                <li key={r.key}>
                  <Link className="row" to={r.animalId ? `/hayvanlar/${r.animalId}` : r.kind === 'mera' ? '/mera' : '/stok'}>{body}</Link>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {stats?.total === 0 && (
        <section className="card">
          <h2>Başlarken</h2>
          <p>İlk hayvanınızı ekleyin. Tüm veriler bu cihazda saklanır ve internet olmadan çalışır. Düzenli yedek almak için Ayarlar'daki dışa aktarmayı kullanın.</p>
          <Link className="btn" to="/hayvanlar/yeni">+ Hayvan ekle</Link>
        </section>
      )}
    </div>
  )
}
