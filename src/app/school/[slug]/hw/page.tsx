import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { deleteHomework, saveHomework } from '../daily'
import { Notice } from '../notice'
import { TaskFields } from './task-fields'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string }> }
type Task = { text: string; marks: number }

export default async function Homework({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner, userId } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Homework</h2><div className="card">Students see their homework under My portal, then Homework.</div></>)
  const [{ data: work }, { data: rooms }, { data: taught }, { data: subjects }, { data: me }] = await Promise.all([
    supabase.from('homework').select('id, class_subject_id, due_on, calculator, tasks').eq('school_id', school.id).order('due_on', { ascending: false }).limit(300),
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('class_subjects').select('id, classroom_id, subject_id, teacher_id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle(),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const subject = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const cs = new Map((taught ?? []).map((x) => [x.id, x]))
  const canSet = (x: { classroom_id: string; teacher_id: string | null }) => canManage || (!!me && (x.teacher_id === me.id || room.get(x.classroom_id)?.class_teacher_id === me.id || room.get(x.classroom_id)?.second_teacher_id === me.id))
  const mine = (taught ?? []).filter(canSet).map((x) => ({ id: x.id, label: `${room.get(x.classroom_id)?.name ?? 'Class'} — ${subject.get(x.subject_id) ?? 'Subject'}` })).sort((a, b) => a.label.localeCompare(b.label))
  const list = (work ?? []).filter((h) => !q.class || cs.get(h.class_subject_id)?.classroom_id === q.class)
  return (
    <>
      <h2>Homework</h2>
      <Notice error={q.error} />
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <div><label>Search</label><TableSearch table="hw" /></div>
        </div>
        {mine.length ? (
          <p style={{ margin: '12px 0 0' }}>
            <Modal label="+ New homework" title="New homework" wide>
              <form action={saveHomework}>
                <input type="hidden" name="slug" value={slug} />
                <label>Class and subject</label>
                <select name="class_subject_id" aria-label="Class and subject" required>{mine.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
                <label>Due date</label>
                <input name="due_on" type="date" aria-label="Due date" required />
                <label className="chk"><input type="checkbox" name="calculator" /> Allow students to use a calculator for this homework</label>
                <TaskFields />
                <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
              </form>
            </Modal>
          </p>
        ) : <p className="hint" style={{ margin: '12px 0 0' }}>You can set homework once you have been given a subject or class.</p>}
      </div>
      <div className="card">
        <div className="tw">
          <table id="hw">
            <thead><tr><th>Class</th><th>Subject</th><th>Task</th><th>Marks</th><th>Due</th><th></th></tr></thead>
            <tbody>
              {list.map((h) => {
                const link = cs.get(h.class_subject_id)
                const tasks = (h.tasks ?? []) as Task[]
                const title = `${room.get(link?.classroom_id ?? '')?.name ?? 'Class'} · ${subject.get(link?.subject_id ?? '') ?? 'Subject'}`
                return (
                  <tr key={h.id} data-r>
                    <td>{room.get(link?.classroom_id ?? '')?.name ?? '—'}</td>
                    <td>{subject.get(link?.subject_id ?? '') ?? '—'}</td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 320 }}>{tasks[0]?.text.slice(0, 80)}{tasks.length > 1 ? ` (+${tasks.length - 1} more)` : ''}</td>
                    <td>{tasks.reduce((n, x) => n + (Number(x.marks) || 0), 0)}</td>
                    <td>{h.due_on}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Modal label="Read" title={title} className="lnk" wide>
                          <p className="hint">Due {h.due_on} · {h.calculator ? 'calculator allowed' : 'no calculator'}</p>
                          <ol style={{ paddingLeft: 20, listStyle: 'decimal' }}>
                            {tasks.map((x, i) => <li key={i} style={{ marginBottom: 8, whiteSpace: 'pre-wrap' }}>{x.text} <span className="hint">({x.marks} marks)</span></li>)}
                          </ol>
                        </Modal>
                        {link && canSet(link) ? (
                          <>
                            <Modal label="Edit" title={`Edit homework · ${title}`} className="lnk" wide>
                              <form action={saveHomework}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="id" value={h.id} />
                                <input type="hidden" name="class_subject_id" value={h.class_subject_id} />
                                <label>Due date</label>
                                <input name="due_on" type="date" defaultValue={h.due_on} aria-label="Due date" required />
                                <label className="chk"><input type="checkbox" name="calculator" defaultChecked={h.calculator} /> Allow students to use a calculator for this homework</label>
                                <TaskFields start={tasks} />
                                <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
                              </form>
                            </Modal>
                            <Link className="lnk" href={`/school/${slug}/hw/${h.id}`}>Register</Link>
                          </>
                        ) : null}
                        {link && canSet(link) ? (
                          <form action={deleteHomework}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={h.id} />
                            <button className="lnk" aria-label="Remove homework">✕</button>
                          </form>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!list.length ? <tr><td colSpan={6} className="hint">No homework yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
