import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { PLAN_MIN, planAllows, planLabel } from '@/lib/plan-features'

// Shown in place of a screen, or a part of one, that the school's plan does not include.
export function UpgradeCard({ slug, need, what, staff }: { slug: string; need: string; what: string; staff: boolean }) {
  return (
    <div className="card">
      <b>🔒 {what} {staff ? `is part of the ${planLabel(need)} plan` : 'is not available at your school'}</b>
      <p style={{ margin: '6px 0 0' }}>{staff ? <>Your school is on a plan that does not include it. The school admin can change the plan under <Link href={`/school/${slug}/billing`}>Plan &amp; Billing</Link>.</> : 'Please ask the school office.'}</p>
    </div>
  )
}

// Wraps every page in one folder: the page opens only when the school's plan includes that screen.
// The Bloom Campus owner can always look.
export function planWall(key: string, what: string) {
  return async function Wall({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
    const { slug } = await params
    const { school, isOwner, roles } = await getSchool(slug)
    const need = PLAN_MIN[key]
    if (isOwner || planAllows(school.plan, need)) return children
    return (<><h2>{what}</h2><UpgradeCard slug={slug} need={need} what={what} staff={roles.some((r) => r !== 'student')} /></>)
  }
}
