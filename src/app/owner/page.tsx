import { Suspense } from 'react'
import Link from 'next/link'
import { requireOwner } from '@/lib/auth'
import { signOut } from '../login/actions'
import { updateSchool } from './actions'
import { NewSchoolForm } from './new-school'

export default function OwnerPage() {
  return (
    <main className="mx-auto flex max-w-4xl flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Bloom Campus owner</h1>
        <form action={signOut}>
          <button className="rounded-lg border px-3 py-1.5 text-sm">Sign out</button>
        </form>
      </div>
      <Suspense fallback={<p className="opacity-70">Loading schools…</p>}>
        <Schools />
      </Suspense>
    </main>
  )
}

async function Schools() {
  const supabase = await requireOwner()
  const { data: schools, error } = await supabase
    .from('schools')
    .select('id, name, slug, plan, status, created_at')
    .order('created_at', { ascending: false })

  return (
    <>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Schools ({schools?.length ?? 0})</h2>
        {error ? <p role="alert" className="text-red-600">We could not load the schools. Please try again.</p> : null}
        {!error && !schools?.length ? <p className="opacity-70">No schools yet. Add the first one below.</p> : null}
        <ul className="flex flex-col gap-3">
          {(schools ?? []).map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
              <div>
                <Link href={`/school/${s.slug}`} className="font-medium underline">
                  {s.name}
                </Link>
                <div className="text-sm opacity-70">
                  Code: {s.slug} · added {new Date(s.created_at).toLocaleDateString('en-GB')}
                </div>
              </div>
              <form action={updateSchool} className="flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="id" value={s.id} />
                <select name="plan" defaultValue={s.plan} aria-label={`Plan for ${s.name}`} className="rounded-lg border px-2 py-1.5">
                  <option value="basic">Basic</option>
                  <option value="standard">Standard</option>
                  <option value="premium">Premium</option>
                </select>
                <select name="status" defaultValue={s.status} aria-label={`Status of ${s.name}`} className="rounded-lg border px-2 py-1.5">
                  <option value="active">Active</option>
                  <option value="suspended">Suspended</option>
                  <option value="pending">Pending</option>
                </select>
                <button className="rounded-lg border px-3 py-1.5">Save</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
      <NewSchoolForm />
    </>
  )
}
