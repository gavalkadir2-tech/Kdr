import { useState } from 'react'

export type Pref = 'buyuk' | 'sade'
const key = (p: Pref) => `suru:pref:${p}`

export function getPref(p: Pref): boolean {
  return localStorage.getItem(key(p)) === '1'
}

/** Görünüm tercihleri <html> sınıfı olarak uygulanır (CSS: html.buyuk, html.sade). */
export function applyPrefs() {
  for (const p of ['buyuk', 'sade'] as const) document.documentElement.classList.toggle(p, getPref(p))
}

export function usePref(p: Pref): [boolean, (v: boolean) => void] {
  const [v, setV] = useState(getPref(p))
  return [v, (nv: boolean) => {
    localStorage.setItem(key(p), nv ? '1' : '0')
    applyPrefs()
    setV(nv)
  }]
}
