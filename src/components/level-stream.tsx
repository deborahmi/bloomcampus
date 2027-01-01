'use client'

import { useState } from 'react'

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

// The Level box of a class, with the Stream box that only secondary classes have (Science, Art, Commercial…).
export function LevelStream({ levels }: { levels: string[] }) {
  const [level, setLevel] = useState(levels[0] ?? 'primary')
  return (
    <>
      <label htmlFor="cl">Level</label>
      <select id="cl" name="level" value={level} onChange={(e) => setLevel(e.target.value)}>
        {levels.map((l) => <option key={l} value={l}>{cap(l)}</option>)}
      </select>
      {level === 'secondary' ? (
        <>
          <label htmlFor="cs">Stream (optional)</label>
          <input id="cs" name="stream" type="text" placeholder="Science, Art, Commercial…" list="cs-known" autoComplete="off" />
          <datalist id="cs-known"><option value="Science" /><option value="Art" /><option value="Commercial" /></datalist>
          <p className="hint" style={{ margin: '4px 0 0' }}>The stream is added to the class name, so SSS 1 with stream Science is saved as “SSS 1 Science”. Add the class again with another stream for SSS 1 Art and SSS 1 Commercial.</p>
        </>
      ) : null}
    </>
  )
}
