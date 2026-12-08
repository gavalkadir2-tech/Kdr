import { Link } from 'react-router-dom'

const ITEMS = [
  { to: '/gruplar', icon: '🏷️', label: 'Gruplar' },
  { to: '/tartim', icon: '⚖️', label: 'Toplu tartım' },
  { to: '/stok', icon: '🌾', label: 'Yem ve stok' },
  { to: '/verim', icon: '📈', label: 'Verim: kuzu büyümesi, süt, kızgınlık' },
  { to: '/finans', icon: '💰', label: 'Finans' },
  { to: '/mera', icon: '🌿', label: 'Mera ve otlaklar' },
  { to: '/raporlar', icon: '📄', label: 'Raporlar (Excel / PDF)' },
  { to: '/ice-aktar', icon: '📥', label: "Excel'den hayvan yükle" },
  { to: '/ayarlar', icon: '⚙️', label: 'Ayarlar, yedek ve eşitleme' },
]

export default function More() {
  return (
    <ul className="list card">
      {ITEMS.map((i) => (
        <li key={i.to}>
          <Link className="row" to={i.to}><span>{i.icon} {i.label}</span><span className="muted">›</span></Link>
        </li>
      ))}
    </ul>
  )
}
