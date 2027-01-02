import { classOffering } from '@/lib/offering'
import { getSchool } from '@/lib/school'
import { termName } from '@/lib/plans'
import { pickScheme, type Scheme, caParts, caSum } from '@/lib/grading'
import { FilterSelect } from '@/components/filter-select'
import { reopenScores, saveScores, submitScores } from './academics'
import { Notice } from './notice'

export async function ScoresScreen({ slug, page, cs: chosen, error, ok, hw }: { slug: string; page: 'scores' | 'mysub'; cs?: string; error?: string; ok?: string; hw?: string }) {
  const { supabase, school, canManage, userId } = await getSchool(slug)
  const [{ data: term }, { data: taught }, { data: rooms }, { data: subjects }, { data: me }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, results_released, starts_on, ends_on').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
    supabase.from('class_subjects').select('id, classroom_id, subject_id, teacher_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id, sort_order').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle(),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const subject = new Map((subjects ?? []).map((s) => [s.id, s.name]))
  // Management sees every subject. A teacher sees the subjects they teach, and all subjects of a class they are class teacher of.
  const mine = (taught ?? [])
    .filter((x) => (page === 'scores' && canManage) || (me && (x.teacher_id === me.id || room.get(x.classroom_id)?.class_teacher_id === me.id || room.get(x.classroom_id)?.second_teacher_id === me.id)))
    .map((x) => ({ ...x, label: `${subject.get(x.subject_id) ?? 'Subject'} — ${room.get(x.classroom_id)?.name ?? 'Class'}`, order: room.get(x.classroom_id)?.sort_order ?? 0 }))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
  const cs = mine.find((x) => x.id === chosen) ?? mine[0]
  const title = page === 'mysub' ? 'My subjects' : 'Scores'
  if (!term) return (<><h2>{title}</h2><div className="card">Set the current term first, under Academics, then Academic Terms.</div></>)
  if (!cs) return (<><h2>{title}</h2><Notice error={error} /><div className="card">{page === 'mysub' ? 'You have not been given a subject or class yet. Ask the school admin.' : 'No subjects have been added to any class yet. Open a classroom and add its subjects.'}</div></>)

  const [{ data: everyStudent }, { data: scores }, { data: lock }, { data: schemes }, takes] = await Promise.all([
    supabase.from('students').select('id, surname, first_name').eq('school_id', school.id).eq('classroom_id', cs.classroom_id).eq('status', 'active').order('surname').order('first_name'),
    supabase.from('scores').select('student_id, ca, ca2, ca3, exam').eq('term_id', term.id).eq('class_subject_id', cs.id),
    supabase.from('score_locks').select('submitted_at').eq('term_id', term.id).eq('class_subject_id', cs.id).maybeSingle(),
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', school.id),
    classOffering(supabase, school.id, cs.classroom_id),
  ])
  // In a class that registers subjects, only the students who registered this subject are listed.
  const students = (everyStudent ?? []).filter((s) => takes(s.id, cs.id))
  const scheme = pickScheme((schemes ?? []) as Scheme[], cs.classroom_id, cs.subject_id, term.session_year)
  const parts = caParts(scheme)
  const got = new Map((scores ?? []).map((s) => [s.student_id, s]))
  const readOnly = term.results_released || !!lock
  // "Fill from homework": works out each student's share of all homework marks this term and offers it as
  // one CA, out of that CA's maximum. Nothing is saved until the teacher presses Save.
  const fill = !readOnly ? parts.find((c) => c.key === hw) : undefined
  const fromHomework = new Map<string, number>()
  let registers = 0
  if (fill) {
    let q = supabase.from('homework').select('id, tasks, due_on').eq('school_id', school.id).eq('class_subject_id', cs.id)
    if (term.starts_on) q = q.gte('due_on', term.starts_on)
    if (term.ends_on) q = q.lte('due_on', term.ends_on)
    const { data: work } = await q.limit(500)
    const { data: marks } = work?.length ? await supabase.from('homework_scores').select('homework_id, student_id, score').in('homework_id', work.map((h) => h.id)) : { data: [] }
    const outOf = new Map((work ?? []).map((h) => [h.id, ((h.tasks ?? []) as { marks: number }[]).reduce((n, x) => n + (Number(x.marks) || 0), 0)]))
    // Only homework whose register has been filled in counts, so an unmarked one does not pull everybody down.
    const used = new Set((marks ?? []).map((m) => m.homework_id))
    registers = used.size
    const total = [...used].reduce((n, id) => n + (outOf.get(id) ?? 0), 0)
    if (total > 0) for (const st of students) {
      const earned = (marks ?? []).filter((m) => m.student_id === st.id).reduce((n, m) => n + Number(m.score), 0)
      fromHomework.set(st.id, Math.round((earned / total) * fill.max * 2) / 2)
    }
  }
  const hidden = (
    <>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="page" value={page} />
      <input type="hidden" name="cs" value={cs.id} />
    </>
  )
  return (
    <>
      <h2>{title}</h2>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      {term.results_released ? <div className="note">🔒 Results for {termName(term)} are published, so these scores are read-only.</div> : lock ? <div className="note">🔒 These scores were submitted on {lock.submitted_at.slice(0, 10)}, so they are read-only.</div> : null}
      <div className="card">
        <FilterSelect name="cs" label="Subject and class" options={mine.map((x) => [x.id, x.label] as [string, string])} />
        <p className="hint" style={{ margin: '10px 0' }}>{termName(term)} · Total offering this subject: <b>{students?.length ?? 0}</b> · {parts.map((c) => `${c.label} is out of ${c.max}, `).join('')}Exam out of {Number(scheme.exam_max)}.</p>
        {!readOnly && parts.length ? (
          <form method="get" data-stay style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', margin: '0 0 10px' }}>
            <input type="hidden" name="cs" value={cs.id} />
            <div><label htmlFor="sc-hw">Fill a CA from the homework registers</label><select id="sc-hw" name="hw" defaultValue={fill?.key ?? ''}><option value="">Choose a CA</option>{parts.map((c) => <option key={c.key} value={c.key}>{c.label} (out of {c.max})</option>)}</select></div>
            <button className="btn g">Fill in</button>
          </form>
        ) : null}
        {fill ? <div className="note">{registers ? <>{fill.label} below has been filled from {registers} homework register{registers === 1 ? '' : 's'} this term: each student’s share of all the homework marks, out of {fill.max}. A student with no score counts as 0. Check the marks, change any you wish, then press Save. Nothing is saved yet.</> : 'No homework register has been filled in for this subject this term, so there is nothing to fill from.'}</div> : null}
        <form action={saveScores}>
          {hidden}
          <div className="tw">
            <table>
              <thead>
                <tr><th>Student</th>{parts.map((c) => <th key={c.key}>{c.label}</th>)}<th>Exam</th><th>Total</th></tr>
              </thead>
              <tbody>
                {(students ?? []).map((s) => {
                  const g = got.get(s.id)
                  const ca = caSum(g, parts)
                  const total = g && (ca !== null || g.exam !== null) ? Math.round((Number(ca ?? 0) + Number(g.exam ?? 0)) * 100) / 100 : null
                  return (
                    <tr key={s.id}>
                      <td>{s.first_name} {s.surname}</td>
                      {parts.map((c) => (
                        <td key={c.key}>{readOnly ? g?.[c.key] ?? '—' : <input key={fill?.key === c.key ? 'hw' : 'own'} name={`${c.key}:${s.id}`} type="number" min={0} max={c.max} step="0.5" defaultValue={fill?.key === c.key && fromHomework.has(s.id) ? fromHomework.get(s.id) : g?.[c.key] ?? ''} aria-label={`${c.label} mark for ${s.first_name} ${s.surname}`} style={{ width: 90 }} />}</td>
                      ))}
                      <td>{readOnly ? g?.exam ?? '—' : <input name={`ex:${s.id}`} type="number" min={0} max={Number(scheme.exam_max)} step="0.5" defaultValue={g?.exam ?? ''} aria-label={`Exam mark for ${s.first_name} ${s.surname}`} style={{ width: 90 }} />}</td>
                      <td>{total ?? '—'}</td>
                    </tr>
                  )
                })}
                {!students?.length ? <tr><td colSpan={3 + parts.length} className="hint">No active students in this class yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
          {!readOnly && students?.length ? <p style={{ margin: '12px 0 0' }}><button className="btn">Save scores</button></p> : null}
        </form>
        {!readOnly && students?.length ? (
          <form action={submitScores} style={{ marginTop: 10 }}>
            {hidden}
            <button className="btn g">Submit scores (locks them)</button>
            <span className="hint"> Save first. After submitting, only the school’s management can reopen them.</span>
          </form>
        ) : null}
        {lock && canManage && !term.results_released ? (
          <form action={reopenScores} style={{ marginTop: 10 }}>
            {hidden}
            <button className="btn g">Reopen for editing</button>
          </form>
        ) : null}
      </div>
    </>
  )
}
