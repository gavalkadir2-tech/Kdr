import { useEffect, useRef, useState } from 'react'
import { Sheet } from './ui'

interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
declare global {
  interface Window {
    BarcodeDetector?: new (opts?: { formats?: string[] }) => Detector
    SpeechRecognition?: new () => SpeechRec
    webkitSpeechRecognition?: new () => SpeechRec
  }
}
interface SpeechRec {
  lang: string
  interimResults: boolean
  continuous: boolean
  start(): void
  stop(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}

export const canScan = () => typeof window !== 'undefined' && !!window.BarcodeDetector && !!navigator.mediaDevices?.getUserMedia

/** Kamerayla küpe üzerindeki barkod / QR kodunu okur (Android Chrome destekler). */
export function ScanButton({ onResult, className = 'btn ghost' }: { onResult: (code: string) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  if (!canScan()) return null
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Kamerayla okut">📷</button>
      {open && <Scanner onClose={() => setOpen(false)} onResult={(c) => { setOpen(false); onResult(c) }} />}
    </>
  )
}

function Scanner({ onResult, onClose }: { onResult: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let stream: MediaStream | undefined
    let stop = false
    const det = new window.BarcodeDetector!()
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!video.current) return
        video.current.srcObject = stream
        await video.current.play()
        while (!stop) {
          const codes = await det.detect(video.current).catch(() => [])
          if (codes.length) {
            navigator.vibrate?.(80)
            onResult(codes[0].rawValue)
            return
          }
          await new Promise((r) => setTimeout(r, 250))
        }
      } catch (e) {
        setErr(`Kamera açılamadı: ${(e as Error).message}`)
      }
    })()
    return () => {
      stop = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [onResult])
  return (
    <Sheet title="Küpeyi okut" onClose={onClose}>
      {err ? <p className="danger">{err}</p> : <video ref={video} className="scanner" playsInline muted />}
      <p className="hint">Küpedeki barkodu veya QR kodu çerçeveye getirin.</p>
    </Sheet>
  )
}

const SR = () => (typeof window !== 'undefined' ? (window.SpeechRecognition ?? window.webkitSpeechRecognition) : undefined)

/** Basılı tutmadan konuşarak metin ekler (Türkçe). Tarayıcı desteklemiyorsa görünmez. */
export function VoiceButton({ onText }: { onText: (t: string) => void }) {
  const [on, setOn] = useState(false)
  const rec = useRef<SpeechRec | null>(null)
  const Ctor = SR()
  if (!Ctor) return null
  function toggle() {
    if (on) {
      rec.current?.stop()
      return
    }
    const r = new Ctor!()
    r.lang = 'tr-TR'
    r.interimResults = false
    r.continuous = false
    r.onresult = (e) => {
      const t = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim()
      if (t) onText(t)
    }
    r.onend = () => setOn(false)
    r.onerror = () => setOn(false)
    rec.current = r
    r.start()
    setOn(true)
  }
  return <button type="button" className={on ? 'btn small rec' : 'btn ghost small'} onClick={toggle}>{on ? '● Dinleniyor…' : '🎤 Sesle yaz'}</button>
}
