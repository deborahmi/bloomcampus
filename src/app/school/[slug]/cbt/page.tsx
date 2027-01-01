import { planGate } from '../plan-gate'
import { getSchool } from '@/lib/school'
import type { Question } from '@/lib/cbt'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { deleteTest, saveTest, toggleCalculator, verifyTest } from '../tests'
import { Notice } from '../notice'
import { QuestionFields } from './question-fields'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string }> }
type Test = { id: string; class_subject_id: string; title: string; minutes: number; calculator: boolean; status: string; questions: Question[]; created_at: string }

export default async function OnlineTests({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner, userId } = await getSchool(slug)
  const gate = await planGate(slug, 'Online tests')
  if (gate) return gate
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Online Tests (CBT) &amp; Exams</h2><div className="card">Students take tests under My portal, then Take tests.</div></>)
  const [{ data: rows }, { data: rooms }, { data: taught }, { data: subjects }, { data: me }, { data: sat }] = await Promise.all([
    supabase.from('cbt_tests').select('id, class_subject_id, title, minutes, calculator, status, questions, created_at').eq('school_id', school.id).order('created_at', { ascending: false }).limit(300),
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('class_subjects').select('id, classroom_id, subject_id, teacher_id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle(),
    supabase.from('cbt_attempts').select('test_id, student_id, started_at, finished_at, score, total, ca_saved').eq('school_id', school.id).limit(5000),
  ])
  const tests = (rows ?? []) as Test[]
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const subject = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const cs = new Map((taught ?? []).map((x) => [x.id, x]))
  const canWrite = (x?: { classroom_id: string; teacher_id: string | null }) => !!x && (canManage || (!!me && (x.teacher_id === me.id || room.get(x.classroom_id)?.class_teacher_id === me.id || room.get(x.classroom_id)?.second_teacher_id === me.id)))
  const mine = (taught ?? []).filter(canWrite).map((x) => ({ id: x.id, label: `${room.get(x.classroom_id)?.name ?? 'Class'} — ${subject.get(x.subject_id) ?? 'Subject'}` })).sort((a, b) => a.label.localeCompare(b.label))
  const list = tests.filter((x) => !q.class || cs.get(x.class_subject_id)?.classroom_id === q.class)
  const sittings = (sat ?? []).filter((a) => a.finished_at)
  const ids = [...new Set(sittings.map((a) => a.student_id))]
  const { data: names } = ids.length ? await supabase.from('students').select('id, first_name, surname').in('id', ids) : { data: [] }
  const who = new Map((names ?? []).map((n) => [n.id, `${n.first_name} ${n.surname}`]))

  const form = (test?: Test) => (
    <form action={saveTest}>
      <input type="hidden" name="slug" value={slug} />
      {test ? <input type="hidden" name="id" value={test.id} /> : null}
      <label>Test title</label>
      <input name="title" type="text" defaultValue={test?.title ?? ''} aria-label="Test title" required />
      <div className="row">
        <div>
          <label>Class and subject</label>
          <select name="class_subject_id" defaultValue={test?.class_subject_id ?? ''} aria-label="Class and subject" required>{mine.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
        </div>
        <div><label>Duration (minutes)</label><input name="minutes" type="number" min={1} max={300} defaultValue={test?.minutes ?? 30} aria-label="Duration in minutes" required /></div>
      </div>
      <label className="chk"><input type="checkbox" name="calculator" defaultChecked={test?.calculator ?? false} /> Allow students to use a calculator in this test</label>
      <QuestionFields id={test?.id ?? 'new'} initial={test?.questions} />
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )
  const act = (action: (fd: FormData) => Promise<void>, id: string, label: string, aria?: string) => (
    <form action={action}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="id" value={id} />
      <button className="lnk" aria-label={aria}>{label}</button>
    </form>
  )
  return (
    <>
      <h2>Online Tests (CBT) &amp; Exams</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Computer-based tests run from Primary 4 up to senior secondary.</div>
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <div><label>Search</label><TableSearch table="cbt" /></div>
        </div>
        {mine.length ? <p style={{ margin: '12px 0 0' }}><Modal label="+ New CBT test" title="New CBT test" wide>{form()}</Modal></p> : <p className="hint" style={{ margin: '12px 0 0' }}>You can write a test once you have been given a subject or class.</p>}
      </div>
      <div className="note">New or edited items start as Pending. Once an admin, principal or head verifies them, students can take them.</div>
      <div className="card">
        <div className="tw">
          <table id="cbt">
            <thead><tr><th>Test</th><th>Class</th><th>Subject</th><th>Questions</th><th>Date</th><th>Status</th><th>Taken</th><th></th></tr></thead>
            <tbody>
              {list.map((x) => {
                const link = cs.get(x.class_subject_id)
                const done = sittings.filter((a) => a.test_id === x.id).sort((a, b) => Number(b.score) - Number(a.score))
                return (
                  <tr key={x.id} data-r>
                    <td>{x.title}</td>
                    <td>{room.get(link?.classroom_id ?? '')?.name ?? '—'}</td>
                    <td>{subject.get(link?.subject_id ?? '') ?? '—'}</td>
                    <td>{x.questions.length}</td>
                    <td>{x.created_at.slice(0, 10)}</td>
                    <td>{x.status === 'verified' ? <span className="ok">Verified</span> : 'Pending'}</td>
                    <td>
                      {done.length ? (
                        <Modal label={`${done.length} result${done.length === 1 ? '' : 's'}`} title={`${x.title}: results`} className="lnk" wide>
                          <div className="tw">
                            <table>
                              <thead><tr><th>Student</th><th>Score</th><th>Saved as 1st CA</th><th>Time taken</th></tr></thead>
                              <tbody>
                                {done.map((a) => {
                                  const mins = Math.round((new Date(a.finished_at!).getTime() - new Date(a.started_at).getTime()) / 60000)
                                  return <tr key={a.student_id}><td>{who.get(a.student_id) ?? '—'}</td><td>{Number(a.score)} of {Number(a.total)}</td><td>{a.ca_saved === null ? '—' : Number(a.ca_saved)}</td><td>{mins} min{mins > x.minutes + 2 ? <span className="no"> · over time</span> : null}</td></tr>
                                })}
                              </tbody>
                            </table>
                          </div>
                        </Modal>
                      ) : '—'}
                    </td>
                    <td>
                      {canWrite(link) ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          {done.length ? null : <Modal label="Edit" title="Edit CBT test" className="lnk" wide>{form(x)}</Modal>}
                          {act(toggleCalculator, x.id, x.calculator ? '🧮 On' : '🧮 Off', `Calculator is ${x.calculator ? 'on' : 'off'} for ${x.title}; switch it`)}
                          {canManage && x.status !== 'verified' ? act(verifyTest, x.id, 'Verify') : null}
                          {act(deleteTest, x.id, '✕', `Remove ${x.title}`)}
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!list.length ? <tr><td colSpan={8} className="hint">No tests yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
