'use client'

import { useEffect, useEffectEvent, useState } from 'react'
import { Loader } from './loader'

// Anything that changes the page without a form or a link (a filter dropdown, for example) calls this
// so the loader shows while the new page is on its way.
export const showBusy = () => document.dispatchEvent(new Event('bc-busy'))

// Shows the loader over the page from the moment a button, link or filter is used until the new page arrives,
// so nobody wonders whether their click was taken or presses Save twice.
export function Busy({ children }: { children: React.ReactNode }) {
  // The page content that was on screen when the work started. New content from the server means it is done.
  const [sentFrom, setSentFrom] = useState<{ page: React.ReactNode } | null>(null)
  const started = useEffectEvent(() => setSentFrom({ page: children }))
  useEffect(() => {
    const submit = (e: Event) => { if (!e.defaultPrevented) started() }
    const click = (e: MouseEvent) => {
      // Heard on the way down (capture), before the link's own handler takes the click over.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      // Only links that load another page of this site: not downloads, new tabs, or the page already open.
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self') || a.origin !== location.origin) return
      if (a.pathname === location.pathname && a.search === location.search) return
      started()
    }
    document.addEventListener('submit', submit)
    document.addEventListener('click', click, true)
    document.addEventListener('bc-busy', started)
    return () => {
      document.removeEventListener('submit', submit)
      document.removeEventListener('click', click, true)
      document.removeEventListener('bc-busy', started)
    }
  }, [])
  const busy = sentFrom !== null && sentFrom.page === children
  // The loader only appears when the wait is long enough to notice. A page that arrives quickly just
  // appears, without a flash of the loader making it feel slower than it is.
  const [slow, setSlow] = useState<{ page: React.ReactNode } | null>(null)
  useEffect(() => {
    if (!busy) return
    const show = setTimeout(() => setSlow(sentFrom), 400)
    // A safety net, so the page can never stay covered.
    const give = setTimeout(() => setSentFrom(null), 15000)
    return () => { clearTimeout(show); clearTimeout(give) }
  }, [busy, sentFrom])
  return (
    <>
      {children}
      {busy && slow === sentFrom ? <Loader label="Working…" over /> : null}
    </>
  )
}
