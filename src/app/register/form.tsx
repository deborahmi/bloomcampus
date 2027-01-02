'use client'

import Link from 'next/link'
import { useActionState, useState } from 'react'
import { registerSchool, verifySchoolCode, type RegisterState } from './actions'

export function RegisterForm({ prices }: { prices: Record<string, string> }) {
  const [state, action, pending] = useActionState<RegisterState, FormData>(registerSchool, null)
  const [enter, setEnter] = useState(false)
  const [check, verify, checking] = useActionState<RegisterState, FormData>(verifySchoolCode, null)
  const step = check?.code ?? state?.code
  if (check?.done) {
    return (
      <div role="status">
        <h2 style={{ marginTop: 0 }}>Email confirmed. {check.done.school} is registered.</h2>
        <p>Bloom Campus will now approve the school. Once it is approved, sign in with <b>{check.done.email}</b> and the password you chose.</p>
        <p style={{ margin: '14px 0 0' }}><Link className="btn" href="/">Back to the home page</Link></p>
      </div>
    )
  }
  if (step && !step.sent) {
    return (
      <div role="status">
        <h2 style={{ marginTop: 0 }}>Your school is registered.</h2>
        <p>We could not email a code to <b>{step.email}</b> right now, so Bloom Campus will contact you to confirm your details before the school opens.</p>
        <p style={{ margin: '14px 0 0' }}><Link className="btn" href="/">Back to the home page</Link></p>
      </div>
    )
  }
  if (step || enter) {
    return (
      <form action={verify} data-stay>
        <h2 style={{ marginTop: 0 }}>Enter the code we emailed you</h2>
        <p>{step ? <>We sent a 6-digit code to <b>{step.email}</b>. It can take a minute, and may be in your spam folder.</> : 'Type the email address you registered with and the 6-digit code from our email.'}</p>
        {step ? <input type="hidden" name="email" value={step.email} /> : (<><label htmlFor="rc-e">Email</label><input id="rc-e" name="email" type="email" maxLength={120} autoComplete="email" required /></>)}
        <label htmlFor="rc-c">6-digit code</label>
        <input id="rc-c" name="code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,8}" maxLength={8} style={{ maxWidth: 200, fontSize: 22, letterSpacing: '.3em' }} />
        {check?.error ? <div className="no" role="alert" style={{ margin: '8px 0' }}>{check.error}</div> : null}
        {check?.code?.note ? <div className="hint" role="status" style={{ margin: '8px 0' }}>{check.code.note}</div> : null}
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn" disabled={checking}>{checking ? 'Checking…' : 'Confirm my email'}</button>
          <button className="btn g" name="resend" value="1" disabled={checking} formNoValidate>Send a new code</button>
        </p>
      </form>
    )
  }
  if (state?.done) {
    return (
      <div role="status">
        <h2 style={{ marginTop: 0 }}>Thank you. {state.done.school} is registered.</h2>
        <p>Bloom Campus will check your details and approve the school. Once it is approved, sign in with <b>{state.done.email}</b> and the password you chose.</p>
        <p style={{ margin: '14px 0 0' }}><Link className="btn" href="/">Back to the home page</Link></p>
      </div>
    )
  }
  return (
    <form action={action} data-stay>
      <div aria-hidden style={{ position: 'absolute', left: -9999, width: 1, height: 1, overflow: 'hidden' }}><label>Website<input name="website" type="text" tabIndex={-1} autoComplete="off" /></label></div>
      <label htmlFor="r1">School name</label>
      <input id="r1" name="name" type="text" maxLength={100} required />
      <div className="row">
        <div>
          <label htmlFor="r2">Plan</label>
          <select id="r2" name="plan" defaultValue="standard">
            {['basic', 'standard', 'premium'].map((p) => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)} · {prices[p]} per student per term</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="r3">Day or boarding</label>
          <select id="r3" name="boarding_mode" defaultValue="day">
            <option value="day">Day only</option>
            <option value="boarding">Boarding only</option>
            <option value="both">Day and boarding</option>
          </select>
        </div>
      </div>
      <label>Levels the school teaches</label>
      {['nursery', 'primary', 'secondary'].map((l) => <label key={l} className="chk" style={{ textTransform: 'capitalize' }}><input type="checkbox" name="levels" value={l} defaultChecked={l === 'primary'} /> {l}</label>)}
      <p style={{ margin: '14px 0 0' }}><b>You, the school admin (proprietor)</b></p>
      <div className="row">
        <div><label htmlFor="r4">First name</label><input id="r4" name="first_name" type="text" maxLength={60} autoComplete="given-name" required /></div>
        <div><label htmlFor="r5">Surname</label><input id="r5" name="surname" type="text" maxLength={60} autoComplete="family-name" required /></div>
      </div>
      <div className="row">
        <div><label htmlFor="r6">Phone</label><input id="r6" name="phone" type="tel" maxLength={30} autoComplete="tel" required /></div>
        <div><label htmlFor="r7">Email (you will sign in with it)</label><input id="r7" name="email" type="email" maxLength={120} autoComplete="email" required /></div>
      </div>
      <div className="row">
        <div><label htmlFor="r8">Password (8 or more characters)</label><input id="r8" name="password" type="password" minLength={8} autoComplete="new-password" required /></div>
        <div><label htmlFor="r9">Password again</label><input id="r9" name="password2" type="password" minLength={8} autoComplete="new-password" required /></div>
      </div>
      <label className="chk"><input type="checkbox" name="agree" required /> I own or run this school, or I have been asked to register it</label>
      {state?.error ? <div className="no" role="alert" style={{ margin: '8px 0' }}>{state.error}</div> : null}
      <p style={{ margin: '12px 0 0' }}><button className="btn" disabled={pending}>{pending ? 'Registering…' : 'Register the school'}</button></p>
      <p className="hint" style={{ margin: '10px 0 0' }}>Registering is free. You pay per student per term, after Bloom Campus approves the school. Already registered? <Link href="/login">Sign in</Link>, or <button type="button" onClick={() => setEnter(true)} style={{ background: 'none', border: 0, padding: 0, color: 'var(--b1)', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}>enter the code from your email</button>.</p>
    </form>
  )
}
