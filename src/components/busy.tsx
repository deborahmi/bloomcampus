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
  // `now` is true for a form (Save, Remove, Submit…): the loader shows at once, so nobody presses twice.
  const [sentFrom, setSentFrom] = useState<{ page: React.ReactNode; now: boolean } | null>(null)
  const [slow, setSlow] = useState<object | null>(null)
  // Once the new page has arrived the wait is over for good. Without this, going back to the earlier page
  // (which the browser may still be holding) would bring the loader up again.
  if (sentFrom !== null && sentFrom.page !== children) setSentFrom(null)
  const started = useEffectEvent((now: boolean) => setSentFrom({ page: children, now }))
  useEffect(() => {
    // Both are heard on the way down (capture), before React's own handlers take the event over.
    const submit = (e: Event) => {
      const form = e.target as HTMLFormElement | null
      // A form marked data-stay shows its result on the same page, so there is no new page to wait for.
      if (form?.dataset?.stay !== undefined) return
      started(true)
    }
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      // Only links that load another page of this site: not downloads, new tabs, or the page already open.
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self') || a.origin !== location.origin) return
      if (a.pathname === location.pathname && a.search === location.search) return
      started(false)
    }
    const other = () => started(false)
    document.addEventListener('submit', submit, true)
    document.addEventListener('click', click, true)
    document.addEventListener('bc-busy', other)
    return () => {
      document.removeEventListener('submit', submit, true)
      document.removeEventListener('click', click, true)
      document.removeEventListener('bc-busy', other)
    }
  }, [])
  const busy = sentFrom !== null && sentFrom.page === children
  useEffect(() => {
    if (!busy) return
    // For a link or a filter the loader waits a moment, so a page that opens quickly does not flash it.
    const show = setTimeout(() => setSlow(sentFrom), 150)
    // The loader keeps going until the page opens. It only gives up after two minutes, which means the
    // page is not coming (no network, for example), so the screen is handed back.
    const give = setTimeout(() => setSentFrom(null), 120000)
    return () => { clearTimeout(show); clearTimeout(give) }
  }, [busy, sentFrom])
  return (
    <>
      {children}
      {busy && (sentFrom.now || slow === sentFrom) ? <Loader label="Working…" over /> : null}
    </>
  )
}
