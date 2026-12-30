import { Suspense } from 'react'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { signOut } from '../login/actions'

const ROLE_LABEL: Record<string, string> = {
  admin: 'School admin (proprietor)',
  principal: 'Principal',
  vice_principal: 'Vice principal',
  head_teacher: 'Head teacher',
  accountant: 'School accountant',
  teacher: 'Teacher',
  house_staff: 'House master or mistress',
  student: 'Student or pupil',
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-2xl p-6 opacity-70">Loading your schools…</main>}>
      <Schools />
    </Suspense>
  )
}

async function Schools() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) redirect('/login')
  const { data: isOwner } = await supabase.rpc('is_platform_owner')
  if (isOwner === true) redirect('/owner')

  // Row-level security returns only this person's own memberships and schools.
  const { data: memberships, error } = await supabase
    .from('memberships')
    .select('role, section, schools ( name, slug, plan, status )')
    .eq('status', 'active')

  return (
    <main className="mx-auto max-w-2xl p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Your schools</h1>
        <form action={signOut}>
          <button className="rounded-lg border px-3 py-1.5 text-sm">Sign out</button>
        </form>
      </div>
      {error ? <p role="alert" className="mt-4 text-red-600">We could not load your schools. Please try again.</p> : null}
      <ul className="mt-6 flex flex-col gap-3">
        {(memberships ?? []).map((m, i) => {
          const school = Array.isArray(m.schools) ? m.schools[0] : m.schools
          return (
            <li key={i} className="rounded-xl border bg-white p-4">
              <Link href={`/school/${school?.slug ?? ''}`} className="font-medium underline">
                {school?.name ?? 'School'}
              </Link>
              <div className="text-sm opacity-70">
                {ROLE_LABEL[m.role] ?? m.role} · {school?.plan} plan · {school?.status}
              </div>
            </li>
          )
        })}
      </ul>
      {!error && !memberships?.length ? (
        <p className="mt-6 opacity-70">You are not attached to an active school. Ask your school admin for help.</p>
      ) : null}
    </main>
  )
}
