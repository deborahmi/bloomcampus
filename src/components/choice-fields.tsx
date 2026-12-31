'use client'

import { useState } from 'react'
import type { Section } from '@/lib/registration'

// The subject list a student (or the staff member correcting it) ticks. Compulsory subjects are ticked
// and locked; a "choose one" group is a set of round buttons; the count is checked against the minimum.
export function ChoiceFields({ list, compulsory, picked, min, locked = false }: { list: Section[]; compulsory: string[]; picked: string[]; min: number | null; locked?: boolean }) {
  const must = new Set(compulsory)
  const [chosen, setChosen] = useState(() => new Set([...picked, ...compulsory]))
  const flip = (id: string, on: boolean) => setChosen((old) => { const next = new Set(old); if (on) next.add(id); else next.delete(id); return next })
  const only = (id: string, among: string[]) => setChosen((old) => { const next = new Set(old); for (const x of among) next.delete(x); next.add(id); return next })
  const all = list.flatMap((s) => s.items)
  const count = all.filter((o) => chosen.has(o.id)).length
  return (
    <>
      {list.map((s) => (
        <fieldset key={s.key} style={{ border: 0, padding: 0, margin: '12px 0 0' }} disabled={locked}>
          <legend style={{ fontWeight: 700 }}>{s.title}</legend>
          {s.items.map((o) => s.pickOne ? (
            <label key={o.id} className="chk"><input type="radio" name={`pg:${s.key}`} value={o.id} checked={chosen.has(o.id)} onChange={() => only(o.id, s.items.map((x) => x.id))} /> {o.name}</label>
          ) : must.has(o.id) ? (
            <label key={o.id} className="chk"><input type="checkbox" checked readOnly disabled /> {o.name} <span className="hint">Compulsory</span></label>
          ) : (
            <label key={o.id} className="chk"><input type="checkbox" name="sj" value={o.id} checked={chosen.has(o.id)} onChange={(e) => flip(o.id, e.target.checked)} /> {o.name} <span className="hint">Elective</span></label>
          ))}
        </fieldset>
      ))}
      <p style={{ margin: '12px 0 0' }} aria-live="polite">Selected: <b>{count}</b>{min ? <> · Minimum: <b>{min}</b> {count >= min ? <span className="ok">✓</span> : <span className="no">{min - count} more needed</span>}</> : null}</p>
    </>
  )
}
