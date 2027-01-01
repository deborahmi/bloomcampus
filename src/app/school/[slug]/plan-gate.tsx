import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { planStanding } from '@/lib/billing'

// Stops a page while the school's Bloom Campus plan is overdue. Returns the message to show, or null to carry on.
export async function planGate(slug: string, what: string): Promise<React.ReactNode | null> {
  const { school, roles, isOwner, canAdmin } = await getSchool(slug)
  if (isOwner) return null
  const s = await planStanding(school)
  if (!s.locked) return null
  const staff = roles.some((r) => r !== 'student')
  return (
    <>
      <h2>{what}</h2>
      <div className="card no" style={{ fontWeight: 400 }}>
        {staff ? (
          <><b>{what} are paused.</b> The school’s Bloom Campus plan for this term is not fully paid. {canAdmin ? <>Pay under <Link href={`/school/${slug}/billing`}>Plan &amp; Billing</Link> and this opens again straight away.</> : 'Please tell the school admin. It opens again as soon as the plan is paid.'} Nothing has been lost.</>
        ) : (
          <><b>{what} are not available right now.</b> Please contact the school office.</>
        )}
      </div>
    </>
  )
}
