import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { addSubjects, deleteSubject, renameSubject, setSubjectStatus } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function Subjects({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: subjects }, { data: taught }, { data: rooms }, { data: staff }] = await Promise.all([
    supabase.from('subjects').select('id, name, status').eq('school_id', school.id).order('name'),
    supabase.from('class_subjects').select('subject_id, classroom_id, teacher_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name, level, stream').eq('school_id', school.id).order('sort_order'),
    supabase.from('staff').select('id, surname, first_name').eq('school_id', school.id),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const person = new Map((staff ?? []).map((s) => [s.id, `${s.first_name} ${s.surname}`]))
  const uniq = (a: (string | null | undefined)[]) => [...new Set(a.filter(Boolean) as string[])]
  return (
    <>
      <h2>Subjects</h2>
      <Notice error={error} />
      {canManage ? (
        <p>
          <Modal label="+ New subject" title="New subject">
            <form action={addSubjects}>
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="sn">Subject (to add several, put one on each line)</label>
              <textarea id="sn" name="names" rows={4} required />
              <p className="hint">Choose which classes take a subject, and who teaches it, on each classroom’s page.</p>
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
            </form>
          </Modal>
        </p>
      ) : null}
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Subject</th><th>Level</th><th>Stream</th><th>Class</th><th>Teacher</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {(subjects ?? []).map((s) => {
                const mine = (taught ?? []).filter((x) => x.subject_id === s.id)
                const classes = mine.map((x) => room.get(x.classroom_id)).filter(Boolean)
                return (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{uniq(classes.map((c) => cap(c!.level))).join(' & ') || '—'}</td>
                    <td>{uniq(classes.map((c) => c!.stream)).join(', ') || 'All streams'}</td>
                    <td>{classes.map((c) => c!.name).join(', ') || '—'}</td>
                    <td>{uniq(mine.map((x) => person.get(x.teacher_id))).join(', ') || '—'}</td>
                    <td>{s.status === 'active' ? 'Active' : 'Inactive'}</td>
                    <td>
                      {canManage ? (
                        <>
                          <Modal label="Edit" title="Edit subject" className="lnk">
                            <form action={renameSubject}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="id" value={s.id} />
                              <label>Subject</label>
                              <input name="name" type="text" defaultValue={s.name} aria-label="Subject name" required />
                              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
                            </form>
                          </Modal>{' · '}
                          <form action={setSubjectStatus}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="status" value={s.status === 'active' ? 'inactive' : 'active'} />
                            <button className="lnk">{s.status === 'active' ? 'Switch off' : 'Switch on'}</button>
                          </form>
                          {' · '}
                          <form action={deleteSubject}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={s.id} />
                            <button className="lnk" aria-label={`Remove ${s.name}`}>✕</button>
                          </form>
                        </>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!subjects?.length ? <tr><td colSpan={7} className="hint">No subjects yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
