'use client'

import { useEffect, useState } from 'react'

// A round arrow in the corner that appears once the page has been scrolled, and goes back to the top.
export function ToTop() {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const check = () => setShow(window.scrollY > 400)
    check()
    window.addEventListener('scroll', check, { passive: true })
    return () => window.removeEventListener('scroll', check)
  }, [])
  if (!show) return null
  return (
    <button type="button" className="totop" aria-label="Back to the top" title="Back to the top" onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
    </button>
  )
}
