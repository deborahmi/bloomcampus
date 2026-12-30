'use client'

import { useState } from 'react'

// Works out a sum like 2+3×4 with the usual order: × and ÷ before + and −.
export function work(sum: string): number | null {
  const parts = sum.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').match(/\d+\.?\d*|\.\d+|[+\-*/]/g)
  if (!parts || parts.join('') !== sum.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-')) return null
  const nums: number[] = []
  const ops: string[] = []
  let wantNumber = true
  let sign = 1
  for (const p of parts) {
    if (wantNumber) {
      if (p === '-') { sign = -sign; continue }
      if (p === '+') continue
      if (!/^[\d.]/.test(p)) return null
      nums.push(sign * Number(p)); sign = 1; wantNumber = false
    } else {
      if (/^[\d.]/.test(p)) return null
      ops.push(p); wantNumber = true
    }
  }
  if (wantNumber || !nums.length) return null
  const sums: number[] = [nums[0]]
  const plus: string[] = []
  ops.forEach((op, i) => {
    if (op === '*') sums[sums.length - 1] *= nums[i + 1]
    else if (op === '/') sums[sums.length - 1] /= nums[i + 1]
    else { plus.push(op); sums.push(nums[i + 1]) }
  })
  const out = plus.reduce((n, op, i) => (op === '+' ? n + sums[i + 1] : n - sums[i + 1]), sums[0])
  return Number.isFinite(out) ? Math.round(out * 1e10) / 1e10 : null
}

const KEYS = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '=', '+']

export function Calculator() {
  const [sum, setSum] = useState('')
  const press = (k: string) => {
    if (k === '=') { const out = work(sum); setSum(out === null ? 'Error' : String(out)); return }
    setSum((sum === 'Error' ? '' : sum) + k)
  }
  return (
    <div style={{ width: 220, border: '1px solid var(--ln)', borderRadius: 12, padding: 10, background: 'var(--sf)' }}>
      <output aria-live="polite" aria-label="Calculator display" style={{ display: 'block', minHeight: 34, padding: '6px 8px', marginBottom: 8, textAlign: 'right', border: '1px solid var(--ln)', borderRadius: 8, fontVariantNumeric: 'tabular-nums', overflowX: 'auto' }}>{sum || '0'}</output>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
        {KEYS.map((k) => <button key={k} type="button" className={k === '=' ? 'btn' : 'btn g'} style={{ padding: '8px 0' }} onClick={() => press(k)} aria-label={k === '÷' ? 'divide' : k === '×' ? 'times' : k === '−' ? 'minus' : k === '+' ? 'plus' : k === '=' ? 'equals' : k === '.' ? 'point' : k}>{k}</button>)}
        <button type="button" className="btn g" style={{ gridColumn: 'span 2', padding: '8px 0' }} onClick={() => setSum('')}>Clear</button>
        <button type="button" className="btn g" style={{ gridColumn: 'span 2', padding: '8px 0' }} onClick={() => setSum(sum === 'Error' ? '' : sum.slice(0, -1))} aria-label="Delete last">⌫</button>
      </div>
    </div>
  )
}
