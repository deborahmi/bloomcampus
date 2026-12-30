import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { addClassSubject, removeClassSubject, setSubjectTeacher, updateClass } from '../../actions'
import { Notice } from '../../notice'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string }> }

export default async function ClassDetail({ params, searchParams }: Props) {
  const { slug, id } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: room }, { data: staff }, { data: subjects }, { data: taught }] = await Promise.all([
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id').eq('school_id', school.id).eq('id', id).maybeSingle(),
    supabase.from('staff').select('id, surname, first_name').eq('school_id', school.id).eq('status', 'active').order('surname'),
    supabase.from('subjects').select('id, name').eq('school_id', school.id).eq('status', 'active').order('name'),
    supabase.from('class_subjects').select('id, subject_id, teacher_id').eq('classroom_id', id),
  ])
  if (!room) redirect(`/school/${slug}/rooms`)
  const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name]))
  const person = new Map((staff ?? []).map((s) => [s.id, `${s.first_name} ${s.surname}`]))
  const inClass = new Set((taught ?? []).map((x) => x.subject_id))
  const notYet = (subjects ?? []).filter((s) => !inClass.has(s.id))
  const rows = [...(taught ?? [])].sort((a, b) => (subjectName.get(a.subject_id) ?? '').localeCompare(subjectName.get(b.subject_id) ?? ''))
  const staffOptions = (
    <>
      <option value="">—</option>
      {(staff ?? []).map((s) => <option key={s.id} value={s.id}>{person.get(s.id)}</option>)}
    </>
  )
  return (
    <>
      <h2>{room.name}</h2>
      <p><Link href={`/school/${slug}/rooms`}>← All classrooms</Link></p>
      <Notice error={error} />
      {canManage ? (
        <form action={updateClass} className="card">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={room.id} />
          <div className="row">
            <div>
              <label htmlFor="k1">Class teacher</label>
              <select id="k1" name="class_teacher_id" defaultValue={room.class_teacher_id ?? ''}>{staffOptions}</select>
            </div>
            <div>
              <label htmlFor="k2">2nd class teacher (optional)</label>
              <select id="k2" name="second_teacher_id" defaultValue={room.second_teacher_id ?? ''}>{staffOptions}</select>
            </div>
          </div>
          <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
        </form>
      ) : null}
      <div className="card">
        <b>Subjects in this class ({rows.length})</b>
        {canManage && notYet.length ? (
          <p style={{ marginTop: 10 }}>
            <Modal label="+ Add subjects" title={`Add subjects to ${room.name}`}>
              <form action={addClassSubject}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="classroom_id" value={room.id} />
                {notYet.map((s) => (
                  <label key={s.id} className="chk"><input type="checkbox" name="subject_id" value={s.id} /> {s.name}</label>
                ))}
                <label htmlFor="at">Teacher for the ticked subjects (optional)</label>
                <select id="at" name="teacher_id">{staffOptions}</select>
                <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
              </form>
            </Modal>
          </p>
        ) : null}
        {canManage && !subjects?.length ? <p className="hint" style={{ marginTop: 10 }}>Add the school’s subjects first on the <Link href={`/school/${slug}/subj`}>Subjects</Link> page.</p> : null}
        <div className="tw">
          <table>
            <thead>
              <tr><th>Subject</th><th>Teacher</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{subjectName.get(r.subject_id) ?? 'Subject (switched off)'}</td>
                  <td>
                    {canManage ? (
                      <form action={setSubjectTeacher} style={{ display: 'flex', gap: 6 }}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="classroom_id" value={room.id} />
                        <input type="hidden" name="id" value={r.id} />
                        <select name="teacher_id" defaultValue={r.teacher_id ?? ''} aria-label="Subject teacher" style={{ minWidth: 170 }}>{staffOptions}</select>
                        <button className="btn g">Save</button>
                      </form>
                    ) : (
                      person.get(r.teacher_id) ?? '—'
                    )}
                  </td>
                  <td>
                    {canManage ? (
                      <form action={removeClassSubject}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="classroom_id" value={room.id} />
                        <input type="hidden" name="id" value={r.id} />
                        <button className="lnk" aria-label="Remove subject from class">✕</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={3} className="hint">No subjects yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
