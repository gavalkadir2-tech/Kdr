import { useEffect } from 'react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { useReminders } from './lib/hooks'
import { notifyDue } from './lib/notify'
import { useSyncStatus } from './lib/useSync'
import AnimalDetail from './pages/AnimalDetail'
import AnimalForm from './pages/AnimalForm'
import Animals from './pages/Animals'
import Breeding from './pages/Breeding'
import Dashboard from './pages/Dashboard'
import Finance from './pages/Finance'
import Groups from './pages/Groups'
import Health from './pages/Health'
import Import from './pages/Import'
import More from './pages/More'
import Pastures from './pages/Pastures'
import Performance from './pages/Performance'
import Reports from './pages/Reports'
import Weighing from './pages/Weighing'
import Settings from './pages/Settings'
import Stock from './pages/Stock'

const NAV = [
  { to: '/', label: 'Pano', icon: '🏠' },
  { to: '/hayvanlar', label: 'Sürü', icon: '🐑' },
  { to: '/saglik', label: 'Sağlık', icon: '💉' },
  { to: '/ureme', label: 'Üreme', icon: '🍼' },
  { to: '/daha', label: 'Daha', icon: '☰' },
]

export default function App() {
  const reminders = useReminders()
  const sync = useSyncStatus()
  useEffect(() => {
    if (reminders) void notifyDue(reminders)
  }, [reminders])

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">Sürü</NavLink>
        <div className="chips">
          {sync.state !== 'kapali' && (
            <NavLink to="/ayarlar" className="sync-pill" title={sync.error}>
              {{ cevrimdisi: '⚪ Çevrimdışı', esitleniyor: '🔄 Eşitleniyor', tamam: '☁️ Güncel', hata: '⚠️ Eşitlenemedi' }[sync.state]}
            </NavLink>
          )}
          <NavLink to="/ayarlar" className="icon-btn" aria-label="Ayarlar">⚙️</NavLink>
        </div>
      </header>
      <main className="content">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/hayvanlar" element={<Animals />} />
          <Route path="/hayvanlar/yeni" element={<AnimalForm />} />
          <Route path="/hayvanlar/:id" element={<AnimalDetail />} />
          <Route path="/hayvanlar/:id/duzenle" element={<AnimalForm />} />
          <Route path="/saglik" element={<Health />} />
          <Route path="/ureme" element={<Breeding />} />
          <Route path="/stok" element={<Stock />} />
          <Route path="/ayarlar" element={<Settings />} />
          <Route path="/finans" element={<Finance />} />
          <Route path="/daha" element={<More />} />
          <Route path="/mera" element={<Pastures />} />
          <Route path="/raporlar" element={<Reports />} />
          <Route path="/tartim" element={<Weighing />} />
          <Route path="/verim" element={<Performance />} />
          <Route path="/gruplar" element={<Groups />} />
          <Route path="/ice-aktar" element={<Import />} />
          <Route path="*" element={<p className="empty">Sayfa bulunamadı.</p>} />
        </Routes>
      </main>
      <nav className="bottomnav">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'}>
            <span aria-hidden>{n.icon}</span>
            <span>{n.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
