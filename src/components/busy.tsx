'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { Loader } from './loader'

// Shows the loader over the page from the moment a form is sent until the new page arrives,
// so nobody wonders whether their click was taken or presses Save twice.
export function Busy({ children }: { children: React.ReactNode }) {
  // The page content that was on screen when a form was sent. New content from the server means the work is done.
  const [sentFrom, setSentFrom] = useState<{ page: React.ReactNode } | null>(null)
  const started = useEffectEvent(() => setSentFrom({ page: children }))
  useEffect(() => {
    const start = (e: Event) => { if (!e.defaultPrevented) started() }
    document.addEventListener('submit', start)
    return () => document.removeEventListener('submit', start)
  }, [])
  const busy = sentFrom !== null && sentFrom.page === children
  // A safety net, so the page can never stay covered.
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setSentFrom(null), 20000)
    return () => clearTimeout(timer)
  }, [busy])
  return (
    <>
      {children}
      {busy ? <Loader label="Working…" over /> : null}
    </>
  )
}
