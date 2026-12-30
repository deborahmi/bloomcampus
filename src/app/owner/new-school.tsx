'use client'

import { useActionState } from 'react'
import { createSchool, type FormState } from './actions'

const field = 'rounded-lg border px-3 py-2'
const label = 'flex flex-col gap-1 text-sm'

export function NewSchoolForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(createSchool, null)
  return (
    <form action={action} className="grid gap-3 rounded-xl border bg-white p-4 sm:grid-cols-2">
      <h2 className="text-lg font-semibold sm:col-span-2">Add a school</h2>
      <label className={label}>
        School name
        <input name="name" required className={field} />
      </label>
      <label className={label}>
        School code (students type this to sign in)
        <input name="slug" placeholder="Made from the name if left empty" autoCapitalize="none" className={field} />
      </label>
      <label className={label}>
        Plan
        <select name="plan" defaultValue="standard" className={field}>
          <option value="basic">Basic</option>
          <option value="standard">Standard</option>
          <option value="premium">Premium</option>
        </select>
      </label>
      <label className={label}>
        Day or boarding
        <select name="boarding_mode" defaultValue="day" className={field}>
          <option value="day">Day only</option>
          <option value="boarding">Boarding only</option>
          <option value="both">Day and boarding</option>
        </select>
      </label>
      <fieldset className="flex flex-wrap gap-4 text-sm sm:col-span-2">
        <legend className="mb-1">Levels</legend>
        {['nursery', 'primary', 'secondary'].map((l) => (
          <label key={l} className="flex items-center gap-2 capitalize">
            <input type="checkbox" name="levels" value={l} defaultChecked={l === 'primary'} /> {l}
          </label>
        ))}
      </fieldset>
      <h3 className="mt-2 font-medium sm:col-span-2">School admin (proprietor)</h3>
      <label className={label}>
        Surname
        <input name="surname" required className={field} />
      </label>
      <label className={label}>
        First name
        <input name="first_name" required className={field} />
      </label>
      <label className={label}>
        Email (used to sign in)
        <input name="email" type="email" required className={field} />
      </label>
      <label className={label}>
        Starting password (8 characters or more)
        <input name="password" type="text" minLength={8} required autoComplete="off" className={field} />
      </label>
      <div className="flex items-center gap-3 sm:col-span-2">
        <button disabled={pending} className="rounded-lg bg-linear-to-br from-brand to-brand-2 px-4 py-2 font-medium text-white disabled:opacity-60">
          {pending ? 'Creating…' : 'Create school'}
        </button>
        {state?.error ? <p role="alert" className="text-sm text-red-600">{state.error}</p> : null}
        {state?.ok ? <p role="status" className="text-sm text-green-700">{state.ok}</p> : null}
      </div>
    </form>
  )
}
