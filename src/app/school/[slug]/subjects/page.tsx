import { getSchool } from '@/lib/school'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { classOffering } from '@/lib/offering'
import { FilterSelect } from '@/components/filter-select'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ class?: string; student?: string }> }

export default async function StudentSubjects({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school } = await getSchool(slug)
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>Student Subjects</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  const { data: everyRoom } = await supabase.from('classrooms').select('id, name, subject_choice').eq('school_id', school.id).order('sort_order').order('name')
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const room = rooms.find((r) => r.id === q.class) ?? rooms[0]
  if (!room) return (<><h2>Student Subjects</h2><div className="card">Add classrooms first.</div></>)
  const [{ data: students }, { data: taught }, { data: subjects }, { data: staff }, { data: groups }, takes] = await Promise.all([
    supabase.from('students').select('id, surname, first_name').eq('school_id', school.id).eq('classroom_id', room.id).eq('status', 'active').order('surname').order('first_name'),
    supabase.from('class_subjects').select('id, subject_id, teacher_id').eq('school_id', school.id).eq('classroom_id', room.id),
    supabase.from('subjects').select('id, name, elective, group_id').eq('school_id', school.id),
    supabase.from('staff').select('id, title, surname, first_name').eq('school_id', school.id),
    supabase.from('subject_groups').select('id, pick_one').eq('school_id', school.id),
    classOffering(supabase, school.id, room.id),
  ])
  const of = new Map((subjects ?? []).map((s) => [s.id, s]))
  const person = new Map((staff ?? []).map((s) => [s.id, `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`]))
  const pickOne = new Set((groups ?? []).filter((g) => g.pick_one).map((g) => g.id))
  const list = (taught ?? []).filter((x) => of.has(x.subject_id)).map((x) => ({ ...x, s: of.get(x.subject_id)! })).sort((a, b) => a.s.name.localeCompare(b.s.name))
  const type = (s: { elective: boolean; group_id: string | null }) => (!room.subject_choice ? 'Compulsory' : pickOne.has(s.group_id ?? '') ? 'Choose one' : s.elective ? 'Elective' : 'Compulsory')
  const pupil = (students ?? []).find((s) => s.id === q.student)
  const shown = pupil ? list.filter((x) => takes(pupil.id, x.id)) : list
  return (
    <>
      <h2>Student Subjects</h2>
      <div className="note">The subjects each pupil offers. Pick All to see every subject in the class and how many pupils offer each.</div>
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" shown={room.id} options={rooms.map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="student" label="Name" options={[['', 'All'], ...(students ?? []).map((s) => [s.id, `${s.first_name} ${s.surname}`] as [string, string])]} />
        </div>
        <p style={{ margin: '12px 0 0' }}>Total in class: <b>{students?.length ?? 0}</b> pupils</p>
      </div>
      <div className="card">
        <b>{pupil ? `${pupil.first_name} ${pupil.surname}: ${shown.length} subjects` : `All subjects in ${room.name}`}</b>
        <div className="tw">
          <table>
            <thead><tr><th>Subject</th><th>Type</th>{pupil ? null : <th>Offering</th>}<th>Teacher</th></tr></thead>
            <tbody>
              {shown.map((x) => (
                <tr key={x.id}>
                  <td>{x.s.name}</td>
                  <td>{type(x.s)}</td>
                  {pupil ? null : <td><b>{(students ?? []).filter((s) => takes(s.id, x.id)).length}</b> of {students?.length ?? 0}</td>}
                  <td>{x.teacher_id ? person.get(x.teacher_id) ?? '—' : '—'}</td>
                </tr>
              ))}
              {!shown.length ? <tr><td colSpan={4} className="hint">This class has no subjects yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
        {room.subject_choice ? <p className="hint" style={{ margin: '10px 0 0' }}>A pupil whose registration is not verified yet is counted in every subject.</p> : null}
      </div>
    </>
  )
}
