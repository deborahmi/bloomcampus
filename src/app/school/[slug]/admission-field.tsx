'use client'

import { useEffect, useRef, useState } from 'react'

// The admission number box on the new-student form. It suggests the next number for the section the chosen
// class is in (secondary has its own run of numbers), and stops suggesting once the number is typed by hand.
export function AdmissionField({ next, levelOf, start }: { next: Record<string, string>; levelOf: Record<string, string>; start: string }) {
  const box = useRef<HTMLInputElement>(null)
  const [value, setValue] = useState(start)
  const [series, setSeries] = useState('')
  const typed = useRef(false)
  useEffect(() => {
    const pick = box.current?.form?.elements.namedItem('classroom_id')
    if (!(pick instanceof HTMLSelectElement)) return
    const sync = () => {
      const s = levelOf[pick.value] ? (levelOf[pick.value] === 'secondary' ? 'secondary' : 'junior') : ''
      setSeries(s)
      if (!typed.current && s) setValue(next[s] ?? '')
    }
    sync()
    pick.addEventListener('change', sync)
    return () => pick.removeEventListener('change', sync)
  }, [next, levelOf])
  return (
    <div>
      <label htmlFor="s1">Admission number</label>
      <input ref={box} id="s1" name="admission_no" type="text" value={value} onChange={(e) => { typed.current = true; setValue(e.target.value) }} required />
      <p className="hint" style={{ margin: '2px 0 0' }}>{series ? `Suggested from the last ${series === 'secondary' ? 'secondary' : 'nursery and primary'} number${next[series] ? '' : ': none yet, so type the first one'}.` : 'Choose the class to get a suggested number.'}</p>
    </div>
  )
}
