import Link from 'next/link'
import { requireOwner } from '@/lib/auth'

export default async function PlatformOverview() {
  const supabase = await requireOwner()
  const [{ data: schools }, { count: students }] = await Promise.all([
    supabase.from('schools').select('status, plan'),
    supabase.from('students').select('id', { count: 'exact', head: true }),
  ])
  const all = schools ?? []
  const n = (fn: (s: (typeof all)[number]) => boolean) => all.filter(fn).length
  return (
    <>
      <h2>Platform overview</h2>
      <div className="stats">
        <div className="stat"><b>{all.length}</b>Schools</div>
        <div className="stat"><b>{n((s) => s.status === 'active')}</b>Active</div>
        <div className="stat"><b>{n((s) => s.status === 'pending')}</b>Waiting for approval</div>
        <div className="stat"><b>{n((s) => s.status === 'suspended')}</b>Suspended</div>
        <div className="stat"><b>{students ?? 0}</b>Students &amp; pupils</div>
      </div>
      <div className="card">
        <b>Schools by plan</b>
        {['basic', 'standard', 'premium'].map((p) => (
          <p key={p} className="hint" style={{ margin: '8px 0 0', textTransform: 'capitalize' }}>{p}: {n((s) => s.plan === p)}</p>
        ))}
        <p style={{ margin: '12px 0 0' }}><Link href="/owner/schools">Manage schools</Link></p>
      </div>
    </>
  )
}
