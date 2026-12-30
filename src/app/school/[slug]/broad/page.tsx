import { getSchool } from '@/lib/school'
import { termName } from '@/lib/plans'
import { classResults } from '@/lib/report'
import { ordinal } from '@/lib/grading'
import { FilterSelect } from '@/components/filter-select'
import { ExportLink } from '@/components/export-link'
import { PrintButton } from '@/components/print-button'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ class?: string; term?: string }> }

export default async function Broadsheets({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Broadsheets</h2><div className="card">You do not have access to this page.</div></>)
  const [{ data: terms }, { data: rooms }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
  ])
  const term = terms?.find((t) => t.id === q.term) ?? terms?.find((t) => t.is_current) ?? terms?.[0]
  const room = rooms?.find((r) => r.id === q.class) ?? rooms?.[0]
  if (!term || !room) return (<><h2>Broadsheets</h2><div className="card">Add a term and at least one classroom first.</div></>)
  const { results, ranked } = await classResults(supabase, school.id, room.id, term)
  const subjects = results[0]?.lines.map((l) => l.subject) ?? []
  const average = (i: number) => {
    const marks = results.map((r) => r.lines[i]?.total).filter((n): n is number => n !== null && n !== undefined)
    return marks.length ? Math.round((marks.reduce((a, b) => a + b, 0) / marks.length) * 10) / 10 : null
  }
  return (
    <>
      <h2>Broadsheets</h2>
      <div className="card noprint">
        <div className="row">
          <FilterSelect name="class" label="Class" options={(rooms ?? []).map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="term" label="Term" options={(terms ?? []).map((t) => [t.id, termName(t)] as [string, string])} />
        </div>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}><ExportLink slug={slug} what="broad" query={{ class: room.id, term: term.id }} /> <PrintButton label="🖨 Print" /></p>
      </div>
      <div className="card">
        <b>{room.name} · {termName(term)}</b> <span className="hint">· every subject’s total for every student</span>
        <div className="tw">
          <table>
            <thead>
              <tr><th>#</th><th>Student</th>{subjects.map((s) => <th key={s}>{s}</th>)}<th>Total</th><th>Average</th><th>Position</th></tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>{r.name}</td>
                  {r.lines.map((l) => <td key={l.subject}>{l.total ?? '—'}</td>)}
                  <td><b>{r.lines.reduce((n, l) => n + (l.total ?? 0), 0)}</b></td>
                  <td>{r.average === null ? '—' : `${r.average}%`}</td>
                  <td>{r.position ? `${ordinal(r.position)} of ${ranked}` : '—'}</td>
                </tr>
              ))}
              {results.length ? (
                <tr><th></th><th>Class average</th>{subjects.map((s, i) => <th key={s}>{average(i) ?? '—'}</th>)}<th></th><th></th><th></th></tr>
              ) : <tr><td colSpan={subjects.length + 5} className="hint">No active students in this class.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
