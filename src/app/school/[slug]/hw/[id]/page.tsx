import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { saveHomeworkScores } from '../../daily'
import { Notice } from '../../notice'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string }> }

// The homework register: one score per student, out of the homework's total marks.
export default async function HomeworkRegister({ params, searchParams }: Props) {
  const { slug, id } = await params
  const q = await searchParams
  const { supabase, school, roles, isOwner } = await getSchool(slug)
  if (!/^[0-9a-f-]{36}$/.test(id) || (!isOwner && !roles.some((r) => r !== 'student'))) notFound()
  const { data: hw } = await supabase.from('homework').select('id, class_subject_id, due_on, tasks').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!hw) notFound()
  const { data: link } = await supabase.from('class_subjects').select('classroom_id, subject_id').eq('school_id', school.id).eq('id', hw.class_subject_id).maybeSingle()
  const [{ data: room }, { data: subject }, { data: students }, { data: scores }] = await Promise.all([
    supabase.from('classrooms').select('name').eq('id', link?.classroom_id ?? '').maybeSingle(),
    supabase.from('subjects').select('name').eq('id', link?.subject_id ?? '').maybeSingle(),
    supabase.from('students').select('id, first_name, surname').eq('school_id', school.id).eq('classroom_id', link?.classroom_id ?? '').eq('status', 'active').order('surname').order('first_name').limit(2000),
    supabase.from('homework_scores').select('student_id, score').eq('homework_id', hw.id),
  ])
  const total = ((hw.tasks ?? []) as { marks: number }[]).reduce((n, x) => n + (Number(x.marks) || 0), 0)
  const got = new Map((scores ?? []).map((s) => [s.student_id, Number(s.score)]))
  return (
    <>
      <h2>Homework register</h2>
      <p><Link href={`/school/${slug}/hw`}>← Homework</Link></p>
      <Notice error={q.error} />
      <form action={saveHomeworkScores} className="card">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={hw.id} />
        <p className="hint" style={{ margin: 0 }}>{subject?.name ?? 'Subject'} · {room?.name ?? 'Class'} · Due {hw.due_on} · Out of {total} · {got.size} of {students?.length ?? 0} scored</p>
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th style={{ width: 140 }}>Score</th></tr></thead>
            <tbody>
              {(students ?? []).map((s) => (
                <tr key={s.id}>
                  <td>{s.first_name} {s.surname}</td>
                  <td><input name={`score:${s.id}`} type="number" min={0} max={total} step="0.5" defaultValue={got.get(s.id) ?? ''} aria-label={`Score for ${s.first_name} ${s.surname}`} style={{ padding: 6 }} /></td>
                </tr>
              ))}
              {!students?.length ? <tr><td colSpan={2}>No students in this class.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="hint">Leave a box empty for a student who has not handed it in. Students see their own score under Homework. To use them for a CA, open the subject’s scores and choose “Fill a CA from the homework registers”.</p>
        <button className="btn">Save scores</button>
      </form>
    </>
  )
}
