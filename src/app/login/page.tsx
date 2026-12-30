'use client'

import { useActionState, useState } from 'react'
import { signIn, signInStudent, type LoginState } from './actions'

const field = 'rounded-lg border px-3 py-2'
const label = 'flex flex-col gap-1 text-sm'

export default function LoginPage() {
  const [who, setWho] = useState<'staff' | 'student'>('staff')
  const [staffState, staffAction, staffPending] = useActionState<LoginState, FormData>(signIn, null)
  const [studentState, studentAction, studentPending] = useActionState<LoginState, FormData>(signInStudent, null)
  const tab = (id: 'staff' | 'student', text: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={who === id}
      onClick={() => setWho(id)}
      className={`flex-1 rounded-md px-3 py-1.5 text-sm ${who === id ? 'bg-linear-to-br from-brand to-brand-2 text-white' : ''}`}
    >
      {text}
    </button>
  )
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 p-6">
      <h1 className="text-2xl font-semibold">Sign in to Bloom Campus</h1>
      <div role="tablist" className="flex gap-1 rounded-lg border p-1">
        {tab('staff', 'Staff')}
        {tab('student', 'Student or pupil')}
      </div>
      {who === 'staff' ? (
        <form action={staffAction} className="flex flex-col gap-3">
          <label className={label}>
            Email
            <input name="email" type="email" autoComplete="email" required className={field} />
          </label>
          <label className={label}>
            Password
            <input name="password" type="password" autoComplete="current-password" required className={field} />
          </label>
          {staffState?.error ? <p role="alert" className="text-sm text-red-600">{staffState.error}</p> : null}
          <button disabled={staffPending} className="rounded-lg bg-linear-to-br from-brand to-brand-2 px-4 py-2 font-medium text-white disabled:opacity-60">
            {staffPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      ) : (
        <form action={studentAction} className="flex flex-col gap-3">
          <label className={label}>
            School code
            <input name="school" autoCapitalize="none" required className={field} />
          </label>
          <label className={label}>
            Admission number
            <input name="admission_no" autoCapitalize="none" required className={field} />
          </label>
          <label className={label}>
            Password
            <input name="password" type="password" autoComplete="current-password" required className={field} />
          </label>
          {studentState?.error ? <p role="alert" className="text-sm text-red-600">{studentState.error}</p> : null}
          <button disabled={studentPending} className="rounded-lg bg-linear-to-br from-brand to-brand-2 px-4 py-2 font-medium text-white disabled:opacity-60">
            {studentPending ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      )}
    </main>
  )
}
