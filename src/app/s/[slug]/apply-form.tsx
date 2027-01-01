'use client'

import { useActionState } from 'react'
import { apply, type ApplyState } from './actions'

// The application form on a school's public page: for a child's place, or for a job.
export function ApplyForm({ slug, kind, choices }: { slug: string; kind: 'student' | 'staff'; choices: string[] }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(apply, {})
  if (state.ok) return <p role="status" className="card ok">{state.ok}</p>
  const child = kind === 'student'
  return (
    <form action={action} data-stay>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="kind" value={kind} />
      {state.error ? <p role="alert" className="card no">{state.error}</p> : null}
      <label htmlFor={`${kind}-n`}>{child ? 'Child’s full name' : 'Your full name'}</label>
      <input id={`${kind}-n`} name="name" type="text" maxLength={120} autoComplete={child ? 'off' : 'name'} required />
      <label htmlFor={`${kind}-w`}>{child ? 'Class applying for' : 'Position applying for'}</label>
      {choices.length ? (
        <select id={`${kind}-w`} name="wanted" required defaultValue="">
          <option value="" disabled>Choose…</option>
          {choices.map((c) => <option key={c}>{c}</option>)}
        </select>
      ) : <input id={`${kind}-w`} name="wanted" type="text" maxLength={80} required />}
      {child ? (
        <>
          <div className="row">
            <div><label htmlFor="st-g">Gender</label><select id="st-g" name="gender" defaultValue=""><option value="">—</option><option>Female</option><option>Male</option></select></div>
            <div><label htmlFor="st-b">Date of birth</label><input id="st-b" name="date_of_birth" type="date" /></div>
          </div>
          <label htmlFor="st-p">Parent or guardian’s name</label>
          <input id="st-p" name="guardian_name" type="text" maxLength={120} autoComplete="name" required />
        </>
      ) : null}
      <div className="row">
        <div><label htmlFor={`${kind}-ph`}>Phone</label><input id={`${kind}-ph`} name="phone" type="tel" maxLength={30} autoComplete="tel" required /></div>
        <div><label htmlFor={`${kind}-e`}>Email (optional)</label><input id={`${kind}-e`} name="email" type="email" maxLength={120} autoComplete="email" /></div>
      </div>
      <label htmlFor={`${kind}-x`}>{child ? 'Anything the school should know (optional)' : 'Your qualifications and experience'}</label>
      <textarea id={`${kind}-x`} name="note" rows={3} maxLength={600} />
      <div aria-hidden="true" style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}><label>Leave this empty<input name="website" type="text" tabIndex={-1} autoComplete="off" /></label></div>
      <p style={{ margin: '12px 0 0' }}><button className="btn" disabled={pending}>{pending ? 'Sending…' : 'Send application'}</button></p>
    </form>
  )
}
