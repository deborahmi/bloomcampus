'use client'

import { useEffect, useRef, useState } from 'react'
import type { AskedQuestion } from '@/lib/cbt'
import { Calculator } from '@/components/calculator'
import { submitTest } from '../../tests'

type Props = { slug: string; id: string; title: string; questions: AskedQuestion[]; endsAt: number; calculator: boolean }

// Answers are also kept in this browser while the test runs, so a refresh does not lose them.
function saved(key: string, count: number): (number | null)[] {
  try {
    const list = JSON.parse(sessionStorage.getItem(key) ?? '[]')
    if (Array.isArray(list)) return Array.from({ length: count }, (_, i) => (Number.isInteger(list[i]) ? list[i] : null))
  } catch { /* nothing kept */ }
  return Array.from({ length: count }, () => null)
}

export function TestRunner({ slug, id, title, questions, endsAt, calculator }: Props) {
  const key = `bc-test-${id}`
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null))
  const [at, setAt] = useState(0)
  const [left, setLeft] = useState<number | null>(null)
  const [showCalc, setShowCalc] = useState(false)
  const [sending, setSending] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const sent = useRef(false)

  useEffect(() => {
    const kept = saved(key, questions.length)
    if (kept.some((x) => x !== null)) setAnswers(kept) // eslint-disable-line react-hooks/set-state-in-effect -- restoring from the browser after the first paint
  }, [key, questions.length])

  useEffect(() => {
    const tick = () => {
      const now = Math.max(0, Math.round((endsAt - Date.now()) / 1000))
      setLeft(now)
      if (now <= 0 && !sent.current) { sent.current = true; form.current?.requestSubmit() }
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [endsAt])

  const choose = (option: number) => {
    const next = answers.map((x, i) => (i === at ? option : x))
    setAnswers(next)
    try { sessionStorage.setItem(key, JSON.stringify(next)) } catch { /* the answers still go with the form */ }
  }
  const question = questions[at]
  const done = answers.filter((x) => x !== null).length
  const clock = left === null ? '—:—' : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
  return (
    <form ref={form} action={submitTest} onSubmit={() => { sent.current = true; setSending(true); try { sessionStorage.removeItem(key) } catch { /* fine */ } }}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="answers" value={JSON.stringify(answers)} />
      <div className="card" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <b>{title}</b>
        <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          {calculator ? <button type="button" className="btn g" aria-expanded={showCalc} onClick={() => setShowCalc(!showCalc)}>🧮 Calculator</button> : null}
          <b role="timer" aria-label={`Time left ${clock}`} className={left !== null && left <= 60 ? 'no' : undefined} style={{ fontVariantNumeric: 'tabular-nums' }}>⏱ {clock}</b>
        </span>
      </div>
      {showCalc ? <div style={{ marginBottom: 12 }}><Calculator /></div> : null}
      <div className="card">
        <p className="hint" style={{ margin: 0 }}>{question.marks} mark{question.marks === 1 ? '' : 's'} · Question {at + 1} of {questions.length}</p>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ fontSize: 18, fontWeight: 700, margin: '8px 0', whiteSpace: 'pre-wrap' }}>{question.q}</legend>
          {question.options.map((o, i) => (
            <label key={i} className="chk"><input type="radio" name="o" checked={answers[at] === i} onChange={() => choose(i)} /> {'ABCDEFGH'[i]}. {o}</label>
          ))}
        </fieldset>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {questions.map((_, i) => <button key={i} type="button" className={i === at ? 'btn' : 'btn g'} aria-current={i === at ? 'step' : undefined} aria-label={`Question ${i + 1}${answers[i] === null ? ', not answered' : ', answered'}`} style={{ padding: '4px 10px', opacity: answers[i] === null && i !== at ? 0.6 : 1 }} onClick={() => setAt(i)}>{i + 1}</button>)}
        </p>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {at > 0 ? <button type="button" className="btn g" onClick={() => setAt(at - 1)}>Back</button> : null}
          {at < questions.length - 1 ? <button type="button" className="btn" onClick={() => setAt(at + 1)}>Next</button> : null}
          <button className={at === questions.length - 1 ? 'btn' : 'btn g'} disabled={sending}>{sending ? 'Sending…' : 'Finish and submit'}</button>
          <span className="hint" aria-live="polite">{done} of {questions.length} answered</span>
        </p>
        <p className="hint" style={{ margin: '8px 0 0' }}>When the time runs out, your answers are sent by themselves. You cannot take the test again.</p>
      </div>
    </form>
  )
}
