'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { findSchools, signIn, signInStudent, type LoginState } from '@/app/login/actions'
import { Modal } from './modal'

type School = { name: string; slug: string }

export function LoginForm({ school: fixed }: { school?: School }) {
  const [who, setWho] = useState('student')
  const [staffState, staffAction, staffPending] = useActionState<LoginState, FormData>(signIn, null)
  const [studentState, studentAction, studentPending] = useActionState<LoginState, FormData>(signInStudent, null)
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState<School[]>([])
  const [school, setSchool] = useState<School | null>(fixed ?? null)
  const [hint, setHint] = useState('Type at least 5 letters, then pick your school.')

  async function search(value: string) {
    setTyped(value)
    setSchool(null)
    if (value.trim().length < 5) { setFound([]); setHint('Type at least 5 letters, then pick your school.'); return }
    const list = await findSchools(value)
    setFound(list)
    setHint(list.length ? 'Pick your school from the list.' : 'No school found with that name.')
  }
  const student = who === 'student'
  const state = student ? studentState : staffState
  const pending = student ? studentPending : staffPending
  return (
    <form action={student ? studentAction : staffAction}>
      <label htmlFor="lr">I am a</label>
      <select id="lr" value={who} onChange={(e) => setWho(e.target.value)}>
        <option value="student">Student / Pupil</option>
        <option value="teacher">Teacher</option>
        <option value="mgmt">Principal / Head teacher / Vice principal</option>
        <option value="accountant">School accountant/bursar</option>
        <option value="admin">School admin (proprietor)</option>
      </select>
      {student ? (
        <>
          {fixed ? <p style={{ margin: '10px 0 0' }}><span className="hint">School</span><br /><b>{fixed.name}</b></p> : null}
          <div hidden={!!fixed}>
          <label htmlFor="lsc">School</label>
          <div style={{ position: 'relative' }}>
            <input id="lsc" type="text" autoComplete="off" placeholder="Type the first 5 letters of your school" value={school ? school.name : typed} onChange={(e) => search(e.target.value)} aria-describedby="lsh" />
            {found.length && !school ? (
              <div className="sl">
                {found.map((s) => (
                  <button type="button" key={s.slug} onClick={() => { setSchool(s); setFound([]); setHint('') }}>{s.name}</button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="hint" id="lsh" aria-live="polite" style={{ minHeight: 18 }}>{hint}</div>
          </div>
          <input type="hidden" name="school" value={school?.slug ?? ''} />
          <label htmlFor="lad">Admission number</label>
          <input id="lad" name="admission_no" type="text" autoComplete="off" required />
        </>
      ) : (
        <>
          <label htmlFor="lem">Email</label>
          <input id="lem" name="email" type="email" autoComplete="email" required />
        </>
      )}
      <label htmlFor="lpw">Password</label>
      <input id="lpw" name="password" type="password" autoComplete="current-password" required />
      {state?.error ? <div className="no" role="alert" style={{ margin: '8px 0' }}>{state.error}</div> : null}
      <p style={{ margin: '12px 0 0' }}>
        <button className="btn" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </p>
      <p className="hint" style={{ margin: '12px 0 0' }}>
        Parents sign in with their child’s login. New school? <Link href="/register" style={{ textDecoration: 'underline' }}>Create a school account</Link> (free).
      </p>
    </form>
  )
}

export function LoginButton({ label = 'Log in', className = 'btn g', school }: { label?: string; className?: string; school?: School }) {
  return (
    <Modal label={label} title="Sign in" className={className}>
      <LoginForm school={school} />
    </Modal>
  )
}
