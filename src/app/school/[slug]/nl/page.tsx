import { getSchool } from '@/lib/school'

export default async function MyNewsletters({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  const [{ data }, { data: room }] = await Promise.all([
    supabase.from('newsletters').select('id, title, body, issue_date, audience, author').eq('school_id', school.id).lte('issue_date', new Date().toISOString().slice(0, 10)).order('issue_date', { ascending: false }).limit(100),
    me ? supabase.from('classrooms').select('level').eq('id', me.classroom_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  // A parent sees the newsletters for everyone and for their child's part of the school.
  const part = room?.level === 'secondary' ? 'secondary' : 'nursery_primary'
  const list = (data ?? []).filter((n) => !me || n.audience === 'all' || n.audience === part)
  return (
    <>
      <h2>Newsletter</h2>
      {list.map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.issue_date}{n.author ? ` · ${n.author}` : ''}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
        </div>
      ))}
      {!list.length ? <div className="card hint">No newsletters yet.</div> : null}
    </>
  )
}
