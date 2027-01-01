import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Loader } from '@/components/loader'
import { signOut } from '../login/actions'
import '../proto.css'

// Nobody stops here any more: after signing in, a person goes straight to their own portal.
// The owner goes to the owner portal, everyone else to their school. (In a school with branches,
// the branch box at the top of the portal moves between them.)
export default function DashboardPage() {
  return (
    <Suspense fallback={<Loader label="Opening your portal…" />}>
      <Go />
    </Suspense>
  )
}

async function Go() {
  const supabase = await createClient()
  const { data: claims } = await supabase.auth.getClaims()
  if (!claims?.claims) redirect('/login')
  const { data: isOwner } = await supabase.rpc('is_platform_owner')
  if (isOwner === true) redirect('/owner')
  // Row-level security returns only this person's own memberships and schools.
  const { data: memberships } = await supabase.from('memberships').select('schools ( name, slug, status )').eq('status', 'active')
  const schools = (memberships ?? []).map((m) => (Array.isArray(m.schools) ? m.schools[0] : m.schools)).filter((s): s is { name: string; slug: string; status: string } => !!s?.slug)
  const first = schools.filter((s) => s.status === 'active').sort((a, b) => a.name.localeCompare(b.name))[0]
  if (first) redirect(`/school/${first.slug}`)
  const waiting = schools.find((s) => s.status === 'pending')
  return (
    <div className="bc bc-page">
      <section className="mp" style={{ maxWidth: 560, margin: '40px auto' }}>
        <div className="card">
          <b>{waiting ? `${waiting.name} is waiting for approval` : schools.length ? 'Your school’s portal is switched off' : 'No school is linked to this sign-in'}</b>
          <p style={{ margin: '6px 0 12px' }}>{waiting ? 'Bloom Campus has not approved this school yet. You will be able to open it as soon as it is approved.' : schools.length ? 'Please contact your school admin, or Bloom Campus, to have it switched back on.' : 'Ask your school admin to add you, then sign in again.'}</p>
          <form action={signOut}><button className="btn g">Sign out</button></form>
        </div>
      </section>
    </div>
  )
}
