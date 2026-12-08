import { useState } from 'react'
import { CloudSync } from '../components/CloudSync'
import { usePref } from '../lib/prefs'
import { exportAll, importAll } from '../lib/db'
import { todayISO } from '../lib/logic'
import { notificationsSupported, requestNotificationPermission } from '../lib/notify'

export default function Settings() {
  const [perm, setPerm] = useState(notificationsSupported() ? Notification.permission : 'unsupported')
  const [msg, setMsg] = useState('')
  const [big, setBig] = usePref('buyuk')
  const [simple, setSimple] = usePref('sade')

  async function doExport() {
    const blob = new Blob([await exportAll()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `suru-yedek-${todayISO()}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMsg('Yedek indirildi.')
  }

  async function doImport(file?: File) {
    if (!file) return
    if (!confirm('Yedek geri yüklenirse bu cihazdaki tüm veriler yedektekiyle değiştirilir. Devam edilsin mi?')) return
    try {
      await importAll(await file.text())
      setMsg('Yedek geri yüklendi.')
    } catch (e) {
      setMsg(`Hata: ${(e as Error).message}`)
    }
  }

  return (
    <div className="stack">
      <section className="card stack">
        <h2>Görünüm</h2>
        <label className="switch"><input type="checkbox" checked={big} onChange={(e) => setBig(e.target.checked)} /> <span><b>Büyük yazı ve düğmeler</b><br /><small className="muted">Sahada, güneşte ya da eldivenle kullanım için</small></span></label>
        <label className="switch"><input type="checkbox" checked={simple} onChange={(e) => setSimple(e.target.checked)} /> <span><b>Sade görünüm</b><br /><small className="muted">Açıklama yazılarını ve panodaki ek kutuları gizler</small></span></label>
      </section>

      <section className="card stack">
        <h2>Bulut yedek ve eşitleme</h2>
        <CloudSync />
      </section>

      <section className="card stack">
        <h2>Bildirimler</h2>
        <p>Uygulama açıldığında bugünkü ve gecikmiş işler (aşı tekrarı, gebelik kontrolü, kuzulama, bekleme süresi, düşük stok) bildirim olarak gösterilir.</p>
        {perm === 'unsupported' ? <p className="muted">Bu tarayıcı bildirimleri desteklemiyor.</p>
          : perm === 'granted' ? <p>✅ Bildirimler açık.</p>
          : perm === 'denied' ? <p className="danger">Bildirimler tarayıcı ayarlarından engellenmiş.</p>
          : <button type="button" className="btn" onClick={async () => setPerm(await requestNotificationPermission())}>Bildirimlere izin ver</button>}
        <p className="hint">Uygulama kapalıyken de bildirim almak için yukarıda bulut eşitlemeye bağlanıp "Sabah bildirimini aç"ı kullanın.</p>
      </section>

      <section className="card stack">
        <h2>Yedekleme</h2>
        <p>Tüm veriler bu cihazda saklanır ve internet olmadan çalışır. Telefon kaybolursa veriler de kaybolur; düzenli yedek alın.</p>
        <button type="button" className="btn" onClick={doExport}>Yedeği indir (JSON)</button>
        <label className="btn ghost">
          Yedekten geri yükle
          <input type="file" accept="application/json" hidden onChange={(e) => doImport(e.target.files?.[0])} />
        </label>
        {msg && <p>{msg}</p>}
      </section>

      <section className="card">
        <h2>Uygulamayı telefona kur</h2>
        <p>Tarayıcı menüsünden <b>"Ana ekrana ekle"</b> (Android) ya da Paylaş → <b>"Ana Ekrana Ekle"</b> (iPhone) seçin. Kurulduktan sonra internet olmadan açılır.</p>
      </section>
    </div>
  )
}
