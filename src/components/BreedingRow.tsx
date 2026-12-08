import { useState } from 'react'
import { remove } from '../lib/db'
import { expectedLambingDate, formatDate, pregnancyCheckDue } from '../lib/logic'
import type { Breeding } from '../lib/types'
import { LambingForm, PregnancyCheckForm } from './BreedingForms'
import { AnimalLink, Badge } from './ui'

export function breedingStatus(b: Breeding): { label: string; tone: 'gray' | 'green' | 'red' | 'amber' | 'blue' } {
  if (b.lambingDate) return { label: `Doğurdu (${b.lambCount ?? 0})`, tone: 'blue' }
  if (b.pregnancyResult === 'gebe') return { label: 'Gebe', tone: 'green' }
  if (b.pregnancyResult === 'bos') return { label: 'Boş', tone: 'red' }
  return { label: 'Kontrol bekliyor', tone: 'amber' }
}

export function BreedingRow({ b, showEwe = true }: { b: Breeding; showEwe?: boolean }) {
  const [sheet, setSheet] = useState<'check' | 'lamb' | null>(null)
  const st = breedingStatus(b)
  const open = !b.lambingDate && b.pregnancyResult !== 'bos'
  return (
    <li className="row block">
      <div className="row-top">
        <div className="row-main">
          <span>
            {showEwe && <><AnimalLink id={b.eweId} /> · </>}
            {b.method === 'suni' ? 'Suni tohumlama' : 'Aşım'} {formatDate(b.date)}
          </span>
          <small>
            Koç: <AnimalLink id={b.ramId} />
            {b.lambingDate
              ? ` · Doğum ${formatDate(b.lambingDate)}`
              : b.pregnancyResult === 'bos'
                ? ''
                : ` · Tahmini kuzulama ${formatDate(expectedLambingDate(b.date))}`}
            {b.pregnancyResult === 'beklemede' && !b.lambingDate ? ` · Kontrol ${formatDate(pregnancyCheckDue(b.date))}` : ''}
          </small>
        </div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <div className="actions left">
        {!b.lambingDate && <button type="button" className="btn ghost small" onClick={() => setSheet('check')}>Gebelik kontrolü</button>}
        {open && <button type="button" className="btn small" onClick={() => setSheet('lamb')}>Kuzuladı</button>}
        <button
          type="button"
          className="btn ghost small danger"
          onClick={async () => {
            if (confirm('Bu üreme kaydı silinsin mi? (Kuzu kayıtları silinmez)')) await remove('breedings', b.id)
          }}
        >Sil</button>
      </div>
      {sheet === 'check' && <PregnancyCheckForm breeding={b} onClose={() => setSheet(null)} />}
      {sheet === 'lamb' && <LambingForm breeding={b} onClose={() => setSheet(null)} />}
    </li>
  )
}
