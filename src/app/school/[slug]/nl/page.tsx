import { getSchool } from '@/lib/school'
import { FilterSelect } from '@/components/filter-select'
import { termName } from '@/lib/plans'

export default async function MyNewsletters({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ term?: string }> }) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  const { data: terms } = await supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false })
  const term = (terms ?? []).find((x) => x.id === q.term) ?? (terms ?? []).find((x) => x.is_current) ?? terms?.[0]
  const [{ data }, { data: room }] = await Promise.all([
    supabase.from('newsletters').select('id, title, body, issue_date, audience, author').eq('school_id', school.id).eq('term_id', term?.id ?? '00000000-0000-0000-0000-000000000000').lte('issue_date', new Date().toISOString().slice(0, 10)).order('issue_date', { ascending: false }).limit(100),
    me ? supabase.from('classrooms').select('level').eq('id', me.classroom_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  // A parent sees the newsletters for everyone and for their child's part of the school.
  const part = room?.level === 'secondary' ? 'secondary' : 'nursery_primary'
  const list = (data ?? []).filter((n) => !me || n.audience === 'all' || n.audience === part)
  return (
    <>
      <h2>Newsletter</h2>
      {(terms ?? []).length > 1 ? <div className="card"><div className="row"><FilterSelect name="term" label="Term" shown={term?.id} options={(terms ?? []).map((x) => [x.id, termName(x)])} /></div></div> : null}
      {list.map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.issue_date}{n.author ? ` · ${n.author}` : ''}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
        </div>
      ))}
      {!list.length ? <div className="card hint">{term ? `No newsletters for ${termName(term)} yet.` : 'No newsletters yet.'}</div> : null}
    </>
  )
}
