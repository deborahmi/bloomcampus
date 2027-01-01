import { planGate } from '../plan-gate'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { feeLock } from '@/lib/fees-data'
import { createAdminClient } from '@/lib/supabase/admin'
import { startTest } from '../tests'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function TakeTests({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const gate = await planGate(slug, 'Online tests')
  if (gate) return gate
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>Take tests</h2><div className="card">This page is for students. Staff write tests under Academics, then Online Tests (CBT).</div></>)
  const top = (
    <>
      <h2>Take tests</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
    </>
  )
  const lock = await feeLock(supabase, school.id, me.id, 'cbt')
  if (lock) {
    return (
      <>
        {top}
        <div className="card">
          <b>🔒 Online tests are locked</b>
          <p style={{ margin: '6px 0' }}>Your school opens online tests once {lock.need}% of this term’s compulsory fees are paid. So far {lock.pct}% has been paid.</p>
          <Link href={`/school/${slug}/pay2`} className="btn">Pay now</Link>
        </div>
      </>
    )
  }
  let admin
  try { admin = createAdminClient() } catch { return (<>{top}<div className="card">Tests cannot be taken yet. Please tell your school.</div></>) }
  // Students cannot read the tests table themselves (it holds the answers), so the server reads it
  // for them: only verified tests of their own class, and never the questions.
  const [{ data: taught }, { data: subjects }, { data: term }] = await Promise.all([
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const ids = (taught ?? []).map((x) => x.id)
  const [{ data: tests }, { data: mine }] = await Promise.all([
    ids.length && term ? admin.from('cbt_tests').select('id, title, minutes, calculator, class_subject_id, questions').eq('school_id', school.id).eq('status', 'verified').eq('term_id', term.id).in('class_subject_id', ids).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as { id: string; title: string; minutes: number; calculator: boolean; class_subject_id: string; questions: unknown[] }[] }),
    supabase.from('cbt_attempts').select('test_id, finished_at, score, total, ca_saved').eq('student_id', me.id),
  ])
  const name = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const of = new Map((taught ?? []).map((x) => [x.id, name.get(x.subject_id) ?? 'Subject']))
  const sat = new Map((mine ?? []).map((a) => [a.test_id, a]))
  return (
    <>
      {top}
      <div className="note">Only tests verified by the school appear here. You can take each test once, and your score is saved as your first CA.</div>
      {(tests ?? []).map((x) => {
        const a = sat.get(x.id)
        return (
          <div key={x.id} className="card">
            <b>{x.title}</b> <span className="hint">· {of.get(x.class_subject_id)} · {(x.questions ?? []).length} questions · {x.minutes} min{x.calculator ? ' · 🧮 calculator allowed' : ''}</span>
            {a?.finished_at ? (
              <p style={{ margin: '8px 0 0' }}><span className="ok">Done ✓</span> Score: <b>{Number(a.score)} of {Number(a.total)}</b>{a.ca_saved !== null ? <span className="hint"> · saved as first CA: {Number(a.ca_saved)}</span> : null}</p>
            ) : (
              <form action={startTest} style={{ marginTop: 8 }}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={x.id} />
                <button className="btn">{a ? 'Continue test' : 'Start test'}</button>
                {a ? <span className="hint"> The clock has been running since you started.</span> : <span className="hint"> The clock starts as soon as you press this, and does not stop.</span>}
              </form>
            )}
          </div>
        )
      })}
      {!tests?.length ? <div className="card">No tests are available for your class yet.</div> : null}
    </>
  )
}
