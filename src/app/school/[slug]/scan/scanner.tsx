'use client'

import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { recordScan, type ScanResult } from './actions'

type Entry = ScanResult & { at: string; id: number }

// The gate scanner: the phone or laptop camera reads each card's QR code and the scan is saved at once.
// A plug-in scanner gun works too: it types the code into the box and presses Enter.
export function Scanner({ slug }: { slug: string }) {
  const video = useRef<HTMLVideoElement>(null)
  const [on, setOn] = useState(false)
  const [problem, setProblem] = useState('')
  const [direction, setDirection] = useState<'in' | 'out'>('in')
  const [log, setLog] = useState<Entry[]>([])
  const [shown, setShown] = useState<Entry | null>(null)
  const [typed, setTyped] = useState('')
  const dir = useRef(direction)
  const last = useRef({ code: '', at: 0 })
  const busy = useRef(false)
  useEffect(() => { dir.current = direction }, [direction])

  const send = async (code: string) => {
    // The same card held in front of the camera is read many times a second: it is sent once every 15 seconds, and the server never marks anyone twice.
    const t = Date.now()
    if (busy.current || (code === last.current.code && t - last.current.at < 15000)) return
    last.current = { code, at: t }
    busy.current = true
    let result: ScanResult
    try { result = await recordScan(slug, code, dir.current) } catch { result = { ok: false, line: 'No connection. The scan was not saved.' } }
    busy.current = false
    try { navigator.vibrate?.(result.ok ? 60 : [60, 60, 60]) } catch { /* not every device can buzz */ }
    const entry = { ...result, id: t, at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) }
    setShown(entry)
    // A card scanned again is shown on screen, but the list keeps one line per person: the scan that counted.
    if (!result.repeat) setLog((l) => [entry, ...l].slice(0, 40))
  }

  useEffect(() => {
    if (!on) return
    let stream: MediaStream | null = null
    let timer = 0
    let stopped = false
    const canvas = document.createElement('canvas')
    const start = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false })
      } catch {
        setProblem('The camera could not be opened. Allow camera access for this site in your browser, or type the code in the box.')
        setOn(false)
        return
      }
      if (stopped || !video.current) { stream.getTracks().forEach((x) => x.stop()); return }
      video.current.srcObject = stream
      await video.current.play().catch(() => {})
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      timer = window.setInterval(() => {
        const v = video.current
        if (!v || !ctx || v.readyState < 2 || !v.videoWidth) return
        // A smaller copy of the picture is enough to read a code, and keeps slow phones quick.
        const scale = Math.min(1, 640 / v.videoWidth)
        canvas.width = Math.round(v.videoWidth * scale)
        canvas.height = Math.round(v.videoHeight * scale)
        ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
        const found = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })
        if (found?.data) void send(found.data)
      }, 250)
    }
    void start()
    return () => { stopped = true; window.clearInterval(timer); stream?.getTracks().forEach((x) => x.stop()) }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the camera starts and stops with the switch only
  }, [on])

  const newest = shown
  return (
    <>
      <div className="card">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button type="button" className={on ? 'btn g' : 'btn'} onClick={() => { setProblem(''); setOn(!on) }}>{on ? 'Stop the camera' : '📷 Start scanning'}</button>
          <span role="group" aria-label="Direction" style={{ display: 'inline-flex', gap: 6 }}>
            <button type="button" className={direction === 'in' ? 'btn' : 'btn g'} aria-pressed={direction === 'in'} onClick={() => setDirection('in')}>Coming in</button>
            <button type="button" className={direction === 'out' ? 'btn' : 'btn g'} aria-pressed={direction === 'out'} onClick={() => setDirection('out')}>Going out</button>
          </span>
        </div>
        {problem ? <p className="no" role="alert" style={{ margin: '10px 0 0' }}>{problem}</p> : null}
        <div style={{ marginTop: 12, display: on ? 'block' : 'none', maxWidth: 520 }}>
          <video ref={video} muted playsInline style={{ width: '100%', borderRadius: 12, background: '#000', aspectRatio: '4 / 3', objectFit: 'cover' }} />
        </div>
        <div aria-live="assertive" style={{ marginTop: 12, minHeight: 56 }}>
          {newest ? (
            <div className={newest.repeat ? 'note' : newest.ok ? 'ok' : 'no'} style={{ padding: '10px 14px', borderRadius: 12, fontSize: 17, margin: 0 }}>
              <b>{newest.name ?? (newest.ok ? 'Done' : 'Not saved')}</b><br />{newest.line}
            </div>
          ) : <p className="hint" style={{ margin: 0 }}>Hold a card’s QR code in front of the camera. Each scan is saved straight away.</p>}
        </div>
        <form data-stay onSubmit={(e) => { e.preventDefault(); const code = typed.trim(); setTyped(''); if (code) { last.current = { code: '', at: 0 }; void send(code) } }} style={{ marginTop: 12 }}>
          <label htmlFor="sc-t">Or use a scanner gun / type the code</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="sc-t" type="text" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="off" spellCheck={false} placeholder="BC1:…" />
            <button className="btn g">Record</button>
          </div>
        </form>
      </div>
      {log.length ? (
        <div className="card">
          <b>This session</b>
          <div className="tw">
            <table>
              <thead><tr><th>Time</th><th>Name</th><th>Result</th></tr></thead>
              <tbody>{log.map((x) => <tr key={x.id}><td>{x.at}</td><td>{x.name ?? '—'}</td><td><span className={x.ok ? 'ok' : 'no'}>{x.line}</span></td></tr>)}</tbody>
            </table>
          </div>
        </div>
      ) : null}
    </>
  )
}
