'use client'

import { useEffect, useState } from 'react'
import type { PublicTheme } from '@/lib/site-theme'

const KEY = 'bc-site'
const read = (): PublicTheme | null => { try { return JSON.parse(localStorage.getItem(KEY) ?? 'null') } catch { return null } }

// Puts the owner's rule on the <html> element, where the colour picker and the styles look for it.
function apply(t: PublicTheme | null) {
  const d = document.documentElement
  const one = t?.mode === 'one'
  if (one) { d.dataset.ct = String(t.theme); d.dataset.tlock = '1' } else if (d.dataset.tlock) {
    delete d.dataset.tlock
    let mine: string | null = null
    try { mine = localStorage.getItem('bc-theme') } catch { /* keep the default */ }
    d.dataset.ct = mine && /^[0-4]$/.test(mine) ? mine : '2'
  }
  if (one && !t.modes) { d.dataset.mode = 'light'; d.dataset.mlock = '1' } else delete d.dataset.mlock
  if (t?.event?.recolor) d.dataset.ev = '1'
  else delete d.dataset.ev
}

// The owner's Website Theme, applied on every page: one theme for everybody if the owner says so, and the
// colours, greeting and falling symbols of an event while it is on. It asks the server at most once a minute.
export function SiteTheme() {
  const [t, setT] = useState<PublicTheme | null>(null)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    let live = true
    const use = (next: PublicTheme | null) => { if (live) { apply(next); setT(next) } }
    const load = () => fetch('/api/theme').then((r) => (r.ok ? r.json() : null)).then((next: PublicTheme | null) => {
      if (!next) return
      try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private browsing */ }
      use(next)
    }).catch(() => {})
    use(read())
    load()
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => { live = false; window.removeEventListener('focus', onFocus) }
  }, [])
  const e = t?.event
  if (!e) return null
  // Split into whole symbols, so a flag or a family emoji is never cut into its parts.
  const raw = e.syms || e.emoji || ''
  const syms = (typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(raw)].map((x) => x.segment) : [...raw]).filter((c) => c.trim())
  const sb = e.sb || '#1c1c28'
  return (
    <>
      {e.recolor ? <style>{`html[data-ev][data-ev] .bc,html[data-ev][data-ev] .lp{--b1:${e.b1};--b2:${e.b2};--sd:${sb}}html[data-ev] .totop{background:${e.b1}}${e.side === 'gradient' ? `html[data-ev] .bc .side{background:linear-gradient(180deg,${sb},${e.b1})}` : ''}${e.tint ? `html[data-ev]:not([data-mode="dark"]) .bc .mp,html[data-ev]:not([data-mode="dark"]) .bc.bc-page{background:color-mix(in srgb,${e.b1} 7%,#fff)}` : ''}`}</style> : null}
      {e.banner && e.msg && !hidden ? (
        <div className="noprint" role="status" style={{ background: `linear-gradient(90deg,${e.b1},${e.b2})`, color: '#fff', textAlign: 'center', padding: '7px 40px 7px 12px', fontSize: 14, fontWeight: 700, position: 'relative', textShadow: '0 1px 2px rgba(0,0,0,.45)' }}>
          {e.emoji} {e.msg}
          <button type="button" aria-label="Hide this greeting" onClick={() => setHidden(true)} style={{ position: 'absolute', right: 8, top: 3, background: 'transparent', border: 0, color: '#fff', fontSize: 18, cursor: 'pointer', padding: '2px 8px' }}>×</button>
        </div>
      ) : null}
      {e.deco !== 'none' && syms.length ? (
        <div className="evfx noprint" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => (
            <span key={i} style={{ left: `${(i * 37 + 5) % 100}%`, animationName: e.deco === 'rise' ? 'evrise' : 'evfall', animationDuration: `${9 + (i % 5) * 2}s`, animationDelay: `${-(i * 1.7)}s`, fontSize: 16 + (i % 3) * 6 }}>{syms[i % syms.length]}</span>
          ))}
        </div>
      ) : null}
    </>
  )
}
