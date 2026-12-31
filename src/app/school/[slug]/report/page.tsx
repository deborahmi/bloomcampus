import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termName } from '@/lib/plans'
import { classResults } from '@/lib/report'
import { ordinal } from '@/lib/grading'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { setResultsReleased } from '../academics'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string; term?: string }> }

export default async function ReportCards({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>Report Cards</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  const [{ data: terms }, { data: everyRoom }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, is_current, results_released').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
  ])
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const term = terms?.find((t) => t.id === q.term) ?? terms?.find((t) => t.is_current) ?? terms?.[0]
  const room = rooms?.find((r) => r.id === q.class) ?? rooms?.[0]
  if (!term || !room) return (<><h2>Report Cards</h2><div className="card">Add a term and at least one classroom first.</div></>)
  const [{ results, ranked }, { data: cards }] = await Promise.all([
    classResults(supabase, school.id, room.id, term),
    supabase.from('report_cards').select('student_id, teacher_signed, head_signed').eq('term_id', term.id).eq('classroom_id', room.id),
  ])
  const card = new Map((cards ?? []).map((c) => [c.student_id, c]))
  return (
    <>
      <h2>Report Cards</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={(rooms ?? []).map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="term" label="Term" options={(terms ?? []).map((t) => [t.id, termName(t)] as [string, string])} />
          <div>
            <label>Search</label>
            <TableSearch table="report" />
          </div>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>Total: <b>{results.length}</b> students · {room.name} · {termName(term)}</p>
      </div>
      {canManage ? (
        <form action={setResultsReleased}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="term_id" value={term.id} />
          <input type="hidden" name="release" value={term.results_released ? 'no' : 'yes'} />
          <p>
            <button className={term.results_released ? 'btn g' : 'btn'}>{term.results_released ? 'Withdraw published results (to correct scores)' : `Publish results for ${termName(term)}`}</button>
          </p>
        </form>
      ) : null}
      <div className="note">{term.results_released ? `🔒 Results for ${termName(term)} are published. Scores are read-only.` : 'Results are not published yet. Teachers can still enter and correct scores.'}</div>
      <div className="card">
        <div className="tw">
          <table id="report">
            <thead>
              <tr><th>Student</th><th>Class</th><th>Term</th><th>Average</th><th>Position</th><th>Class teacher</th><th>Head</th><th></th></tr>
            </thead>
            <tbody>
              {results.map((r) => (
                <tr key={r.id} data-r>
                  <td>{r.name}</td>
                  <td>{room.name}</td>
                  <td>{termName(term)}</td>
                  <td>{r.average === null ? '—' : `${r.average}%`}</td>
                  <td>{r.position ? `${ordinal(r.position)} of ${ranked}` : '—'}</td>
                  <td>{card.get(r.id)?.teacher_signed ? 'Signed' : 'Pending'}</td>
                  <td>{card.get(r.id)?.head_signed ? 'Signed' : 'Pending'}</td>
                  <td><Link href={`/school/${slug}/report/${r.id}?term=${term.id}`}>Preview · Edit</Link></td>
                </tr>
              ))}
              {!results.length ? <tr><td colSpan={8} className="hint">No active students in this class.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
