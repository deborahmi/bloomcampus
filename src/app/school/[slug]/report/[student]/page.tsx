import { planGate } from '../../plan-gate'
import { logoUrl } from '@/lib/logo'
import { classScope, inScope } from '@/lib/class-teacher'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { termName } from '@/lib/plans'
import { classResults, caHeads } from '@/lib/report'
import { ordinal } from '@/lib/grading'
import { PrintButton } from '@/components/print-button'
import { saveReportCard } from '../../academics'
import { Notice } from '../../notice'

type Props = { params: Promise<{ slug: string; student: string }>; searchParams: Promise<{ error?: string; ok?: string; term?: string }> }

export default async function ReportCard({ params, searchParams }: Props) {
  const { slug, student } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const gate = await planGate(slug, 'Report cards')
  if (gate) return gate
  const [{ data: s }, { data: terms }, { data: prof }] = await Promise.all([
    supabase.from('students').select('id, classroom_id, gender').eq('school_id', school.id).eq('id', student).maybeSingle(),
    supabase.from('terms').select('id, session_year, term_no, is_current, next_term_begins').eq('school_id', school.id),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  if (s && !inScope(await classScope(slug), s.classroom_id)) redirect(`/school/${slug}/report`)
  const term = terms?.find((t) => t.id === q.term) ?? terms?.find((t) => t.is_current)
  if (!s || !term) redirect(`/school/${slug}/report`)
  const [{ results, ranked }, { data: room }, { data: card }] = await Promise.all([
    classResults(supabase, school.id, s.classroom_id, term),
    supabase.from('classrooms').select('name').eq('id', s.classroom_id).single(),
    supabase.from('report_cards').select('teacher_comment, head_comment, times_open, times_present, teacher_signed, head_signed').eq('term_id', term.id).eq('student_id', s.id).maybeSingle(),
  ])
  const r = results.find((x) => x.id === s.id)
  if (!r) redirect(`/school/${slug}/report`)
  const profile = (prof?.profile ?? {}) as Record<string, unknown>
  const text = (k: string) => (typeof profile[k] === 'string' ? (profile[k] as string) : '')
  return (
    <>
      <div className="noprint">
        <h2>Report card</h2>
        <p><Link href={`/school/${slug}/report?term=${term.id}&class=${s.classroom_id}`}>← All report cards</Link></p>
        <Notice error={q.error} />
        {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
        <p><PrintButton /></p>
      </div>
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
          <div>Gender: <b>{s.gender}</b></div>
          <div>Average: <b>{r.average === null ? '—' : `${r.average}%`}</b></div>
          <div>Position: <b>{r.position ? `${ordinal(r.position)} of ${ranked}` : '—'}</b></div>
          <div>Times school opened: <b>{card?.times_open ?? '—'}</b></div>
          <div>Times present: <b>{card?.times_present ?? '—'}</b></div>
        </div>
        <div className="tw">
          <table>
            <thead>
              <tr><th>Subject</th>{caHeads(r.lines).map((h) => <th key={h}>{h}</th>)}<th>Exam</th><th>Total</th><th>Grade</th><th>Remark</th></tr>
            </thead>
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
              {!r.lines.length ? <tr><td colSpan={6} className="hint">This class has no subjects yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <div className="meta" style={{ marginTop: 14 }}>
          <div>Class teacher’s comment:<br /><b>{card?.teacher_comment || '—'}</b><br /><span className="hint">{card?.teacher_signed ? 'Signed ✓' : 'Not signed yet'}</span></div>
          <div>Head’s comment:<br /><b>{card?.head_comment || '—'}</b><br /><span className="hint">{card?.head_signed ? 'Signed ✓' : 'Not signed yet'}</span></div>
          <div>Next term begins: <b>{term.next_term_begins ?? '—'}</b></div>
        </div>
      </div>
      <form action={saveReportCard} className="card noprint">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="student_id" value={s.id} />
        <input type="hidden" name="term_id" value={term.id} />
        <input type="hidden" name="classroom_id" value={s.classroom_id} />
        <b>Comments, attendance and signatures</b>
        <div className="row">
          <div><label htmlFor="r1">Times school opened</label><input id="r1" name="times_open" type="number" min={0} defaultValue={card?.times_open ?? ''} /></div>
          <div><label htmlFor="r2">Times present</label><input id="r2" name="times_present" type="number" min={0} defaultValue={card?.times_present ?? ''} /></div>
        </div>
        <label htmlFor="r3">Class teacher’s comment</label>
        <textarea id="r3" name="teacher_comment" defaultValue={card?.teacher_comment ?? ''} />
        <label className="chk"><input type="checkbox" name="teacher_signed" defaultChecked={card?.teacher_signed ?? false} /> Class teacher has signed</label>
        {canManage ? (
          <>
            <label htmlFor="r4">Head’s comment</label>
            <textarea id="r4" name="head_comment" defaultValue={card?.head_comment ?? ''} />
            <label className="chk"><input type="checkbox" name="head_signed" defaultChecked={card?.head_signed ?? false} /> Head has signed</label>
          </>
        ) : null}
        <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
      </form>
    </>
  )
}
