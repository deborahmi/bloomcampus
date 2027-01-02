'use client'

import { useEffect, useState } from 'react'

// While an event is on and the owner wrote a welcome for it, greets the person once each time they open the
// site. {name} in the message becomes the person's first name.
export function EventWelcome({ name }: { name: string }) {
  const [line, setLine] = useState('')
  useEffect(() => {
    try {
      const site = JSON.parse(localStorage.getItem('bc-site') ?? 'null') as { event?: { welcome?: string; emoji?: string; name?: string } | null } | null
      const welcome = site?.event?.welcome
      const key = `bc-welcomed:${site?.event?.name ?? ''}`
      if (!welcome || sessionStorage.getItem(key)) return
      sessionStorage.setItem(key, '1')
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from the browser's own storage after the page opens
      setLine(`${site?.event?.emoji ?? ''} ${welcome.replaceAll('{name}', name || 'there')}`.trim())
    } catch { /* private browsing: no greeting */ }
  }, [name])
  if (!line) return null
  return (
    <div className="card ok" role="status" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center' }}>
      <b>{line}</b>
      <button type="button" className="btn g" style={{ padding: '2px 10px' }} onClick={() => setLine('')} aria-label="Close the greeting">×</button>
    </div>
  )
}
