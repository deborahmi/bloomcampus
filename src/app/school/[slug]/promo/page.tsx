import { getSchool } from '@/lib/school'
import { FilterSelect } from '@/components/filter-select'
import { promoteStudents } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; from?: string }> }

export default async function PromoteStudents({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) return (<><h2>Promote Students</h2><div className="card">Only the school’s management can promote students.</div></>)
  const { data: rooms } = await supabase.from('classrooms').select('id, name, sort_order').eq('school_id', school.id).order('sort_order').order('name')
  const from = rooms?.find((r) => r.id === q.from) ?? rooms?.[0]
  if (!from) return (<><h2>Promote Students</h2><div className="card">Add classrooms first.</div></>)
  const { data: students } = await supabase.from('students').select('id, surname, first_name, admission_no').eq('school_id', school.id).eq('classroom_id', from.id).eq('status', 'active').order('surname').order('first_name')
  const next = rooms![rooms!.findIndex((r) => r.id === from.id) + 1]
  return (
    <>
      <h2>Promote Students</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">At the end of the session, move each class up. Start from the highest class and work down, so a class is empty before the next one moves into it. Untick anyone who is repeating.</div>
      <div className="card">
        <FilterSelect name="from" label="Class to move" options={(rooms ?? []).map((r) => [r.id, r.name] as [string, string])} />
      </div>
      <form action={promoteStudents} className="card">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="from" value={from.id} />
        <b>{from.name}</b> <span className="hint">· {students?.length ?? 0} active student(s)</span>
        <div className="tw">
          <table>
            <thead><tr><th>Move</th><th>Admission No.</th><th>Student</th></tr></thead>
            <tbody>
              {(students ?? []).map((s) => (
                <tr key={s.id}>
                  <td><input type="checkbox" name="student" value={s.id} defaultChecked aria-label={`Move ${s.first_name} ${s.surname}`} /></td>
                  <td>{s.admission_no}</td>
                  <td>{s.first_name} {s.surname}</td>
                </tr>
              ))}
              {!students?.length ? <tr><td colSpan={3} className="hint">No active students in this class.</td></tr> : null}
            </tbody>
          </table>
        </div>
        {students?.length ? (
          <>
            <label htmlFor="pto">Move the ticked students to</label>
            <select id="pto" name="to" defaultValue={next?.id ?? 'leave'} style={{ maxWidth: 360 }}>
              {(rooms ?? []).filter((r) => r.id !== from.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              <option value="leave">Finished or left the school (keeps their records)</option>
            </select>
            <p className="hint" style={{ margin: '8px 0 0' }}>Results, report cards and payments from earlier terms stay with each student.</p>
            <p style={{ margin: '12px 0 0' }}><button className="btn">Move students</button></p>
          </>
        ) : null}
      </form>
    </>
  )
}
