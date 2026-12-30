import { getSchool } from '@/lib/school'

export default async function Statistics({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: students }, { data: rooms }, { data: term }] = await Promise.all([
    supabase.from('students').select('gender, status, classroom_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, level').eq('school_id', school.id),
    supabase.from('terms').select('session_year, term_no').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const all = students ?? []
  const levelOf = new Map((rooms ?? []).map((r) => [r.id, r.level as string]))
  const count = (fn: (s: (typeof all)[number]) => boolean) => all.filter(fn).length
  const levels = school.levels.map((l) => [l, count((s) => levelOf.get(s.classroom_id) === l)] as const)
  const most = Math.max(1, ...levels.map(([, n]) => n))
  return (
    <>
      <h2>Statistics</h2>
      <p className="hint">
        Whole school{term ? ` · ${['First', 'Second', 'Third'][term.term_no - 1]} Term ${term.session_year}/${String(term.session_year + 1).slice(2)}` : ' · no current term set'}
      </p>
      {canManage ? (
        <>
          <div className="stats">
            <div className="stat"><b>{count((s) => s.gender === 'Male')}</b>Males</div>
            <div className="stat"><b>{count((s) => s.gender === 'Female')}</b>Females</div>
            <div className="stat"><b>{count((s) => s.status === 'active')}</b>Active</div>
            <div className="stat"><b>{count((s) => s.status === 'inactive')}</b>Inactive</div>
          </div>
          <div className="card">
            <b>Students &amp; Pupils by level</b>
            {levels.map(([l, n]) => (
              <div key={l}>
                <p className="hint" style={{ margin: '8px 0 0', textTransform: 'capitalize' }}>{l}: {n}</p>
                <div className="bar" style={{ width: `${Math.max(2, (n / most) * 100)}%` }} />
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className="card">Welcome. Use the menu to open your pages.</div>
      )}
    </>
  )
}
