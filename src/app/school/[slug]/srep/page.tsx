import { planGate } from '../plan-gate'
import { logoUrl } from '@/lib/logo'
import { prefsOf } from '@/lib/admissions'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termFees } from '@/lib/fees-data'
import { ledger, rulesOf } from '@/lib/fees'
import { classResults, caHeads } from '@/lib/report'
import { ordinal } from '@/lib/grading'
import { termName } from '@/lib/plans'
import { createAdminClient } from '@/lib/supabase/admin'
import { FilterSelect } from '@/components/filter-select'
import { PrintButton } from '@/components/print-button'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ term?: string }> }

export default async function MyReportCard({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const gate = await planGate(slug, 'Report cards')
  if (gate) return gate
  const { data: me } = await supabase.from('students').select('id, classroom_id, gender').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>My report card</h2><div className="card">This page is for students and their parents.</div></>)
  const [{ data: terms }, { data: prof }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, is_current, results_released, next_term_begins').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false }),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  const term = terms?.find((t) => t.id === q.term) ?? terms?.find((t) => t.is_current) ?? terms?.[0]
  if (!term) return (<><h2>My report card</h2><div className="card">Your school has not set up a term yet.</div></>)
  const picker = <div className="card noprint"><FilterSelect name="term" label="Term" options={(terms ?? []).map((t) => [t.id, termName(t)] as [string, string])} /></div>
  if (!prefsOf(prof?.profile).studentsSeeReports) return (<><h2>My report card</h2><div className="card">Your school gives out report cards in person. Please collect yours from the school.</div></>)
  if (!term.results_released) return (<><h2>My report card</h2>{picker}<div className="card">Results for {termName(term)} have not been published yet. Please check back later.</div></>)

  // The school's Fee Rules decide how much of the compulsory fees must be paid before results open.
  const need = rulesOf(prof?.profile).results
  const { students, bills, paid } = await termFees(supabase, school.id, term.id)
  const pupil = students.find((s) => s.id === me.id)
  const pct = pupil ? ledger(pupil, bills, paid).pct : 100
  if (pct < need) {
    return (
      <>
        <h2>My report card</h2>
        {picker}
        <div className="card">
          <b>🔒 This result is locked</b>
          <p style={{ margin: '6px 0' }}>Your school opens results once {need}% of the compulsory fees for {termName(term)} are paid. So far {pct}% has been paid.</p>
          <Link href={`/school/${slug}/pay2?term=${term.id}`} className="btn">Pay now</Link>
        </div>
      </>
    )
  }
  // Students cannot read the scores table themselves. The server reads it for them, after the checks above.
  let admin
  try {
    admin = createAdminClient()
  } catch {
    return (<><h2>My report card</h2>{picker}<div className="card">Report cards are not available yet. Please ask the school.</div></>)
  }
  const [{ results, ranked }, { data: room }, { data: card }] = await Promise.all([
    classResults(admin, school.id, me.classroom_id, term),
    admin.from('classrooms').select('name').eq('id', me.classroom_id).single(),
    admin.from('report_cards').select('teacher_comment, head_comment, times_open, times_present, teacher_signed, head_signed').eq('term_id', term.id).eq('student_id', me.id).maybeSingle(),
  ])
  const r = results.find((x) => x.id === me.id)
  const profile = (prof?.profile ?? {}) as Record<string, unknown>
  const text = (k: string) => (typeof profile[k] === 'string' ? (profile[k] as string) : '')
  if (!r) return (<><h2>My report card</h2>{picker}<div className="card">There is no report card for you in {termName(term)}.</div></>)
  return (
    <>
      <div className="noprint">
        <h2>My report card</h2>
        <p><PrintButton /></p>
      </div>
      {picker}
      <div className="rc">
        {logoUrl(prof?.profile) ? (
          // eslint-disable-next-line @next/next/no-img-element -- the school's own logo from its storage
          <img src={logoUrl(prof?.profile)!} alt="" style={{ display: 'block', width: 64, height: 64, objectFit: 'contain', margin: '0 auto 6px' }} />
        ) : null}
        <h3>{school.name}</h3>
        {text('tag') ? <p style={{ textAlign: 'center', margin: '2px 0' }}>{text('tag')}</p> : null}
        {text('loc') ? <p className="hint" style={{ textAlign: 'center', margin: 0 }}>{text('loc')}</p> : null}
        <p style={{ textAlign: 'center', fontWeight: 700, margin: '10px 0 0' }}>REPORT CARD · {termName(term)}</p>
        <div className="meta">
          <div>Name: <b>{r.name}</b></div>
          <div>Admission No.: <b>{r.admission_no}</b></div>
          <div>Class: <b>{room?.name ?? '—'}</b></div>
          <div>Gender: <b>{me.gender}</b></div>
          <div>Average: <b>{r.average === null ? '—' : `${r.average}%`}</b></div>
          <div>Position: <b>{r.position ? `${ordinal(r.position)} of ${ranked}` : '—'}</b></div>
          <div>Times school opened: <b>{card?.times_open ?? '—'}</b></div>
          <div>Times present: <b>{card?.times_present ?? '—'}</b></div>
        </div>
        <div className="tw">
          <table>
            <thead><tr><th>Subject</th>{caHeads(r.lines).map((h) => <th key={h}>{h}</th>)}<th>Exam</th><th>Total</th><th>Grade</th><th>Remark</th></tr></thead>
            <tbody>
              {r.lines.map((l) => (
                <tr key={l.subject}>
                  <td>{l.subject}</td>
                  {caHeads(r.lines).map((h, i) => <td key={h}>{l.parts[i] ? <>{l.parts[i].value ?? '—'} <span className="hint">/ {l.parts[i].max}</span></> : '—'}</td>)}
                  <td>{l.exam ?? '—'} <span className="hint">/ {l.examMax}</span></td>
                  <td><b>{l.total ?? '—'}</b></td>
                  <td>{l.grade}</td>
                  <td>{l.remark}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="meta" style={{ marginTop: 14 }}>
          <div>Class teacher’s comment:<br /><b>{card?.teacher_comment || '—'}</b></div>
          <div>Head’s comment:<br /><b>{card?.head_comment || '—'}</b></div>
          <div>Next term begins: <b>{term.next_term_begins ?? '—'}</b></div>
        </div>
      </div>
    </>
  )
}
