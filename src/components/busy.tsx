'use client'

import { useEffect, useRef, useState } from 'react'


// When a form is sent (Save, Remove, Submit…), the button that was pressed shows a small spinner and
// further presses are ignored until the result arrives. Nothing covers the page.
export function Busy({ children }: { children: React.ReactNode }) {
  const waiting = useRef<{ form: HTMLFormElement; button: HTMLElement | null }[]>([])
  const [sent, setSent] = useState(0)
  const release = () => {
    for (const w of waiting.current) {
      delete w.form.dataset.sent
      w.button?.classList.remove('bc-wait')
      w.button?.removeAttribute('aria-busy')
    }
    waiting.current = []
  }
  useEffect(() => {
    const submit = (e: SubmitEvent) => {
      const form = e.target as HTMLFormElement | null
      // A form marked data-stay shows its result on the same page and looks after its own button.
      // (Only a form that says method="get" in so many words is a plain search form. A form made after moving
      // between pages has no method written on it at all, and the browser then reports "get" for it too.)
      if (!form || form.dataset.stay !== undefined || form.getAttribute('method')?.toLowerCase() === 'get') return
      if (form.dataset.sent) { e.preventDefault(); e.stopPropagation(); return } // already on its way: ignore the extra press
      const button = (e.submitter as HTMLElement | null) ?? form.querySelector<HTMLElement>('button:not([type="button"])')
      form.dataset.sent = '1'
      button?.classList.add('bc-wait')
      button?.setAttribute('aria-busy', 'true')
      waiting.current.push({ form, button })
      setSent((n) => n + 1)
    }
    // Heard at the window on the way down, before anything else handles the form.
    window.addEventListener('submit', submit, true)
    return () => window.removeEventListener('submit', submit, true)
  }, [])
  // New page content from the server means the work is done, so the buttons are handed back.
  useEffect(() => release, [children])
  // If nothing comes back at all (no network, for example), hand the buttons back after a while.
  useEffect(() => {
    if (!sent) return
    const timer = setTimeout(release, 30000)
    return () => clearTimeout(timer)
  }, [sent])
  return <>{children}</>
}
