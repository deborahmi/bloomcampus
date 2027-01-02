import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termFees } from '@/lib/fees-data'
import { ledger, rulesOf } from '@/lib/fees'

type Task = { text: string; marks: number }

export default async function MyHomework({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>Homework</h2><div className="card">This page is for students and their parents. Staff use Academics, then Homework.</div></>)
  const [{ data: term }, { data: prof }, { data: taught }, { data: subjects }] = await Promise.all([
    supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
  ])
  // The school's Fee Rules decide how much must be paid before homework opens.
  const need = rulesOf(prof?.profile).homework
  if (term && need > 0) {
    const { students, bills, paid } = await termFees(supabase, school.id, term.id)
    const pupil = students.find((s) => s.id === me.id)
    const pct = pupil ? ledger(pupil, bills, paid).pct : 100
    if (pct < need) {
      return (
        <>
          <h2>Homework</h2>
          <div className="card">
            <b>🔒 Homework is locked</b>
            <p style={{ margin: '6px 0' }}>Your school opens homework once {need}% of this term’s compulsory fees are paid. So far {pct}% has been paid.</p>
            <Link href={`/school/${slug}/pay2`} className="btn">Pay now</Link>
          </div>
        </>
      )
    }
  }
  const ids = (taught ?? []).map((x) => x.id)
  const { data: work } = ids.length ? await supabase.from('homework').select('id, class_subject_id, due_on, calculator, tasks').in('class_subject_id', ids).order('due_on', { ascending: false }).limit(100) : { data: [] }
  const { data: marks } = work?.length ? await supabase.from('homework_scores').select('homework_id, score').in('homework_id', work.map((h) => h.id)) : { data: [] }
  const mark = new Map((marks ?? []).map((m) => [m.homework_id, Number(m.score)]))
  const name = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const of = new Map((taught ?? []).map((x) => [x.id, name.get(x.subject_id) ?? 'Subject']))
  const today = new Date().toISOString().slice(0, 10)
  return (
    <>
      <h2>Homework</h2>
      {(work ?? []).map((h) => {
        const tasks = (h.tasks ?? []) as Task[]
        return (
          <div key={h.id} className="card">
            <b>{of.get(h.class_subject_id)}</b> <span className="hint">· due {h.due_on}{h.due_on < today ? ' · past due' : ''} · {tasks.reduce((n, x) => n + (Number(x.marks) || 0), 0)} marks · {h.calculator ? 'calculator allowed' : 'no calculator'}</span>
            <ol style={{ paddingLeft: 20, listStyle: 'decimal', margin: '8px 0 0' }}>
              {tasks.map((x, i) => <li key={i} style={{ marginBottom: 6, whiteSpace: 'pre-wrap' }}>{x.text} <span className="hint">({x.marks} marks)</span></li>)}
            </ol>
            {mark.has(h.id) ? <p style={{ margin: '8px 0 0' }}><span className="ok">Your score: {mark.get(h.id)} out of {tasks.reduce((n, x) => n + (Number(x.marks) || 0), 0)}</span></p> : null}
          </div>
        )
      })}
      {!work?.length ? <div className="card hint">No homework has been set for your class.</div> : null}
    </>
  )
}
