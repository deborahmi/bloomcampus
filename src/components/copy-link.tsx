'use client'

import { useState } from 'react'

// A full web address with a Copy button, for links meant to be sent to other people.
export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <a href={url} target="_blank" rel="noopener">{url}</a>
      <button type="button" className="tab" onClick={async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch { /* copying is blocked: the address is on screen to select by hand */ }
      }}>{copied ? 'Copied ✓' : 'Copy link'}</button>
      <span aria-live="polite" className="hint" style={{ position: 'absolute', left: -9999 }}>{copied ? 'Link copied' : ''}</span>
    </span>
  )
}
