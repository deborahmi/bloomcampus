import { getSchool } from '@/lib/school'

// Portal notices come from Bloom Campus only. Schools read them; the owner posts them in the owner portal.
export default async function PortalNotices({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canAdmin, roles, isOwner } = await getSchool(slug)
  const { data } = await supabase.from('platform_notices').select('id, title, body, audience, school_ids, expires_on, created_at').order('created_at', { ascending: false }).limit(100)
  const today = new Date().toISOString().slice(0, 10)
  const staff = isOwner || roles.some((r) => r !== 'student')
  // Only what is meant for this school and for this person's role in it, and not yet expired.
  const list = (data ?? []).filter((n) => (!n.school_ids || n.school_ids.includes(school.id)) && (!n.expires_on || n.expires_on >= today) && (n.audience === 'everyone' || (n.audience === 'staff' && staff) || (n.audience === 'admins' && (canAdmin || isOwner))))
  return (
    <>
      <h2>Portal Notices</h2>
      {list.map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.created_at.slice(0, 10)}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
        </div>
      ))}
      {!list.length ? <div className="card hint">No notices yet.</div> : null}
    </>
  )
}
