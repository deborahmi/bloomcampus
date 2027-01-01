'use client'

import { useState } from 'react'
import { pieces } from '@/lib/letters'

type Head = { school: string; tagline: string; address: string; contact: string; logo: string | null }

// The finished letter. The box above it (not printed) lets anything be changed before printing.
export function LetterSheet({ start, head }: { start: string; head: Head }) {
  const [text, setText] = useState(start)
  return (
    <>
      <details className="card noprint">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Change the wording of this copy before printing</summary>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={16} aria-label="Wording of this copy" style={{ marginTop: 8, minHeight: 320, fontFamily: 'inherit', lineHeight: 1.5 }} />
        <p className="hint" style={{ margin: '4px 0 0' }}>This changes only the copy you are about to print, not the template.</p>
      </details>
      <div className="rc letter" style={{ maxWidth: 760, padding: '28px 34px', lineHeight: 1.55, fontSize: 15 }}>
        <div style={{ textAlign: 'center', borderBottom: '2px solid #333', paddingBottom: 10, marginBottom: 18 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the school's own logo from its storage */}
          {head.logo ? <img src={head.logo} alt="" style={{ width: 64, height: 64, objectFit: 'contain' }} /> : null}
          <div style={{ fontSize: 20, fontWeight: 800 }}>{head.school}</div>
          {head.tagline ? <div style={{ fontStyle: 'italic' }}>{head.tagline}</div> : null}
          {head.address ? <div style={{ fontSize: 13 }}>{head.address}</div> : null}
          {head.contact ? <div style={{ fontSize: 13 }}>{head.contact}</div> : null}
        </div>
        {text.split('\n').map((line, i) => {
          if (!line.trim()) return <div key={i} style={{ height: '0.8em' }} />
          const heading = line.startsWith('# ')
          const parts = pieces(heading ? line.slice(2) : line)
          return (
            <div key={i} style={heading ? { textAlign: 'center', fontWeight: 800, textDecoration: 'underline', margin: '6px 0' } : { whiteSpace: 'pre-wrap' }}>
              {parts.map((p, j) => p.bold ? <b key={j}>{p.text}</b> : p.underline ? <u key={j}>{p.text}</u> : <span key={j}>{p.text}</span>)}
            </div>
          )
        })}
      </div>
    </>
  )
}
