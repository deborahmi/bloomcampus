'use client'

import { useActionState } from 'react'
import { Loader } from '@/components/loader'
import { createSchool, type FormState } from './actions'

export function NewSchoolForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createSchool, null)
  return (
    <form action={action} data-stay>
      <div className="row">
        <div><label htmlFor="n1">School name</label><input id="n1" name="name" type="text" required /></div>
        <div><label htmlFor="n2">School code (web address)</label><input id="n2" name="slug" type="text" placeholder="Made from the name if left empty" autoCapitalize="none" /></div>
      </div>
      <div className="row">
        <div>
          <label htmlFor="n3">Plan</label>
          <select id="n3" name="plan" defaultValue="standard">
            <option value="basic">Basic</option>
            <option value="standard">Standard</option>
            <option value="premium">Premium</option>
          </select>
        </div>
        <div>
          <label htmlFor="n4">Day or boarding</label>
          <select id="n4" name="boarding_mode" defaultValue="day">
            <option value="day">Day only</option>
            <option value="boarding">Boarding only</option>
            <option value="both">Day and boarding</option>
          </select>
        </div>
      </div>
      <label>Levels</label>
      {['nursery', 'primary', 'secondary'].map((l) => (
        <label key={l} className="chk" style={{ textTransform: 'capitalize' }}><input type="checkbox" name="levels" value={l} defaultChecked={l === 'primary'} /> {l}</label>
      ))}
      <p style={{ margin: '12px 0 0' }}><b>School admin (proprietor)</b></p>
      <div className="row">
        <div><label htmlFor="n5">First name</label><input id="n5" name="first_name" type="text" required /></div>
        <div><label htmlFor="n6">Surname</label><input id="n6" name="surname" type="text" required /></div>
      </div>
      <div className="row">
        <div><label htmlFor="n7">Email (used to sign in)</label><input id="n7" name="email" type="email" required /></div>
        <div><label htmlFor="n8">Starting password (8 or more characters)</label><input id="n8" name="password" type="text" minLength={8} required autoComplete="off" /></div>
      </div>
      {state?.error ? <div className="no" role="alert" style={{ margin: '8px 0' }}>{state.error}</div> : null}
      {state?.ok ? <div className="ok" role="status" style={{ margin: '8px 0' }}>{state.ok}</div> : null}
      {pending ? <Loader label="Creating the school…" over /> : null}
      <p style={{ margin: '12px 0 0' }}><button className="btn" disabled={pending}>{pending ? 'Creating…' : 'Create school'}</button></p>
    </form>
  )
}
