'use client'

import { useState } from 'react'
import type { Question } from '@/lib/cbt'

type Draft = { key: number; q: string; options: string[]; answer: number | null; marks: number }
const blank = (key: number): Draft => ({ key, q: '', options: ['', '', '', ''], answer: null, marks: 1 })

// The questions of a test. Each has four answers; the ticked circle is the correct one.
export function QuestionFields({ id, initial }: { id: string; initial?: Question[] }) {
  const [list, setList] = useState<Draft[]>(() => (initial?.length ? initial.map((x, i) => ({ key: i, q: x.q, options: [...x.options, '', '', '', ''].slice(0, Math.max(4, x.options.length)), answer: x.answer, marks: x.marks })) : [blank(0)]))
  const change = (key: number, patch: Partial<Draft>) => setList(list.map((x) => (x.key === key ? { ...x, ...patch } : x)))
  const total = list.reduce((n, x) => n + (Number(x.marks) || 0), 0)
  return (
    <>
      <input type="hidden" name="questions" value={JSON.stringify(list.map(({ q, options, answer, marks }) => ({ q, options, answer, marks })))} />
      {list.map((x, i) => (
        <fieldset key={x.key} style={{ border: '1px solid var(--ln)', borderRadius: 10, padding: 10, margin: '10px 0 0' }}>
          <legend style={{ fontWeight: 700, padding: '0 6px' }}>Question {i + 1}</legend>
          <textarea rows={2} value={x.q} onChange={(e) => change(x.key, { q: e.target.value })} aria-label={`Question ${i + 1}`} />
          {x.options.map((o, at) => (
            <div key={at} style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
              <input type="radio" name={`${id}-cc${x.key}`} checked={x.answer === at} onChange={() => change(x.key, { answer: at })} title="Correct answer" aria-label={`Answer ${'ABCD'[at] ?? at + 1} of question ${i + 1} is correct`} style={{ width: 'auto' }} />
              <b>{'ABCD'[at] ?? at + 1}.</b>
              <input type="text" value={o} onChange={(e) => change(x.key, { options: x.options.map((v, j) => (j === at ? e.target.value : v)) })} aria-label={`Answer ${'ABCD'[at] ?? at + 1} of question ${i + 1}`} style={{ flex: 1 }} />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8 }}>
            <label htmlFor={`${id}-m${x.key}`} style={{ margin: 0 }}>Marks for this question</label>
            <input id={`${id}-m${x.key}`} type="number" min={0.5} step={0.5} value={x.marks} onChange={(e) => change(x.key, { marks: Number(e.target.value) || 0 })} style={{ width: 90 }} />
            {list.length > 1 ? <button type="button" className="lnk" onClick={() => setList(list.filter((y) => y.key !== x.key))}>Remove</button> : null}
          </div>
        </fieldset>
      ))}
      <p style={{ margin: '10px 0 0' }}>
        <button type="button" className="btn g" onClick={() => setList([...list, blank(Math.max(...list.map((y) => y.key)) + 1)])}>+ Add question</button>
        <span className="hint" aria-live="polite"> {list.length} questions · {total} marks</span>
      </p>
      <p className="hint" style={{ margin: '8px 0 0' }}>Tick the circle beside the correct answer. When a student finishes, the score is saved automatically as their first CA, unless a first CA has already been entered.</p>
    </>
  )
}
