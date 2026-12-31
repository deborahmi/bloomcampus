import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { addSubjectToClass, editSubjectInClass, removeSubjectFromClass, removeUnusedSubject } from '../subjects'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string }> }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function Subjects({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: subjects }, { data: taught }, { data: rooms }, { data: staff }] = await Promise.all([
    supabase.from('subjects').select('id, name, status').eq('school_id', school.id).order('name'),
    supabase.from('class_subjects').select('id, subject_id, classroom_id, teacher_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name, level, stream').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('staff').select('id, title, surname, first_name, status').eq('school_id', school.id).order('surname'),
  ])
  const subject = new Map((subjects ?? []).map((s) => [s.id, s]))
  const person = new Map((staff ?? []).map((s) => [s.id, `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`]))
  const order = new Map((rooms ?? []).map((r, i) => [r.id, i]))
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  // One line for each subject in each class, like the prototype: class by class, then by subject name.
  const rows = (taught ?? [])
    .filter((x) => subject.has(x.subject_id) && room.has(x.classroom_id) && (!q.class || x.classroom_id === q.class))
    .sort((a, b) => (order.get(a.classroom_id) ?? 0) - (order.get(b.classroom_id) ?? 0) || subject.get(a.subject_id)!.name.localeCompare(subject.get(b.subject_id)!.name))
  const used = new Set((taught ?? []).map((x) => x.subject_id))
  const unused = q.class ? [] : (subjects ?? []).filter((s) => !used.has(s.id))
  const teachers = (staff ?? []).filter((s) => s.status === 'active')
  const view = <input type="hidden" name="view" value={q.class ?? ''} />
  const teacherBox = (id: string, value?: string | null) => (
    <>
      <label htmlFor={id}>Teacher</label>
      <select id={id} name="teacher_id" defaultValue={value ?? ''}>
        <option value="">— unassigned —</option>
        {teachers.map((s) => <option key={s.id} value={s.id}>{person.get(s.id)}</option>)}
        {value && !teachers.some((s) => s.id === value) ? <option value={value}>{person.get(value) ?? 'Former staff'} (inactive)</option> : null}
      </select>
    </>
  )
  const statusBox = (id: string, value = 'active') => (
    <>
      <label htmlFor={id}>Status</label>
      <select id={id} name="status" defaultValue={value}>
        <option value="active">Active</option>
        <option value="inactive">Inactive</option>
      </select>
    </>
  )
  return (
    <>
      <h2>Subjects</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <div><label>Search</label><TableSearch table="subj" /></div>
        </div>
        {canManage ? (
          <p style={{ margin: '12px 0 0' }}>
            <Modal label="+ New subject" title="Add Subject">
              <form action={addSubjectToClass}>
                <input type="hidden" name="slug" value={slug} />
                {view}
                <label htmlFor="as-c">Class</label>
                <select id="as-c" name="classroom_id" defaultValue={q.class ?? 'all'} required>
                  <option value="all">All classrooms</option>
                  {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
                <label htmlFor="as-n">Subject</label>
                <input id="as-n" name="name" type="text" list="as-known" autoComplete="off" required />
                <datalist id="as-known">{(subjects ?? []).map((s) => <option key={s.id} value={s.name} />)}</datalist>
                <p className="hint" style={{ margin: '4px 0 0' }}>To add several at once, separate them with commas: Mathematics, English Language, Basic Science.</p>
                {teacherBox('as-t')}
                {statusBox('as-s')}
                <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
              </form>
            </Modal>
          </p>
        ) : null}
        <p className="hint" style={{ margin: '10px 0 0' }}>{q.class ? <>Subjects in <b>{room.get(q.class)?.name}</b>: <b>{rows.length}</b></> : <>Choose a class above to see only that class’s subjects.</>}</p>
      </div>
      <div className="card">
        <div className="tw">
          <table id="subj">
            <thead>
              <tr><th>Subject</th><th>Level</th><th>Stream</th><th>Class</th><th>Teacher</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((x) => {
                const s = subject.get(x.subject_id)!
                const c = room.get(x.classroom_id)!
                return (
                  <tr key={x.id} data-r>
                    <td>{s.name}</td>
                    <td>{cap(c.level)}</td>
                    <td>{c.stream || '—'}</td>
                    <td>{c.name}</td>
                    <td>{x.teacher_id ? person.get(x.teacher_id) ?? '—' : <span className="hint">unassigned</span>}</td>
                    <td>{s.status === 'active' ? 'Active' : 'Inactive'}</td>
                    <td>
                      {canManage ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Modal label="Edit" title="Edit Subject" className="lnk">
                            <form action={editSubjectInClass}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="id" value={x.id} />
                              <input type="hidden" name="subject_id" value={s.id} />
                              {view}
                              <label>Class</label>
                              <input type="text" value={c.name} readOnly aria-label="Class" />
                              <label htmlFor={`es-n-${x.id}`}>Subject</label>
                              <input id={`es-n-${x.id}`} name="name" type="text" defaultValue={s.name} required />
                              {teacherBox(`es-t-${x.id}`, x.teacher_id)}
                              {statusBox(`es-s-${x.id}`, s.status)}
                              <p className="hint" style={{ margin: '6px 0 0' }}>The teacher is for {c.name} only. The name and status apply in every class that takes {s.name}.</p>
                              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
                            </form>
                          </Modal>
                          <form action={removeSubjectFromClass}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={x.id} />
                            {view}
                            <button className="lnk" aria-label={`Remove ${s.name} from ${c.name}`}>✕</button>
                          </form>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {unused.map((s) => (
                <tr key={s.id} data-r>
                  <td>{s.name}</td>
                  <td>—</td>
                  <td>—</td>
                  <td><span className="hint">not in any class yet</span></td>
                  <td>—</td>
                  <td>{s.status === 'active' ? 'Active' : 'Inactive'}</td>
                  <td>
                    {canManage ? (
                      <form action={removeUnusedSubject}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="subject_id" value={s.id} />
                        <button className="lnk" aria-label={`Remove ${s.name}`}>✕</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!rows.length && !unused.length ? <tr><td colSpan={7} className="hint">{q.class ? 'This class has no subjects yet.' : 'No subjects yet.'}</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
