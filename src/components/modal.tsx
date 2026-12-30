'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

// A pop-up, as in the prototype. It is drawn at the top level of the page, so it always sits above everything
// and never pushes the button that opened it out of place.
// It has a ✕ in the corner, Escape to close, and focus kept inside while open.
export function Modal({ label, title, className = 'btn', wide, children }: { label: string; title: string; className?: string; wide?: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const first = box.current?.querySelector<HTMLElement>('input:not([type=hidden]),select,textarea')
    ;(first ?? box.current)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
      if (e.key !== 'Tab' || !box.current) return
      const items = [...box.current.querySelectorAll<HTMLElement>('button,a[href],input:not([type=hidden]),select,textarea')].filter((el) => !el.hasAttribute('disabled'))
      if (!items.length) return
      const firstEl = items[0]
      const lastEl = items[items.length - 1]
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus() }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus() }
    }
    document.addEventListener('keydown', onKey)
    const back = opener.current
    return () => { document.removeEventListener('keydown', onKey); back?.focus() }
  }, [open])
  return (
    <>
      <button type="button" ref={opener} className={className} onClick={() => setOpen(true)}>{label}</button>
      {open ? createPortal(
        <div className="bc">
          <div className="ov" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false) }}>
            <div className={`md${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} ref={box}>
              <button type="button" className="x" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
              <h2 id={id}>{title}</h2>
              {children}
              <p style={{ margin: '12px 0 0' }}>
                <button type="button" className="btn g" onClick={() => setOpen(false)}>Cancel</button>
              </p>
            </div>
          </div>
        </div>,
        document.body
      ) : null}
    </>
  )
}
