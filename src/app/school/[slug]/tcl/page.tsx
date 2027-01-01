import { getSchool } from '@/lib/school'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { createAdminClient } from '@/lib/supabase/admin'
import { termFees } from '@/lib/fees-data'
import { ledger, rulesOf } from '@/lib/fees'
import { FilterSelect } from '@/components/filter-select'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ class?: string }> }

export default async function ClassStatus({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school } = await getSchool(slug)
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>Class status</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  const [{ data: everyRoom }, { data: term }, { data: prof }] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('terms').select('id, name').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const room = rooms.find((r) => r.id === q.class) ?? rooms[0]
  const top = (
    <>
      <h2>Class status</h2>
      <div className="note">Green means the student may enter the exam hall. Amounts are not shown.</div>
    </>
  )
  if (!room) return (<>{top}<div className="card">Add classrooms first.</div></>)
  if (!term) return (<>{top}<div className="card">The school has not set the current term yet.</div></>)
  const need = rulesOf(prof?.profile).exam
  // A teacher cannot read payments. The server works out only "cleared or not" for the class they are
  // allowed to see, and nothing about the money itself reaches this page.
  let rows: { id: string; name: string; cleared: boolean }[] = []
  try {
    const { students, bills, paid } = await termFees(createAdminClient(), school.id, term.id, room.id)
    rows = students.map((s) => ({ id: s.id, name: `${s.first_name} ${s.surname}`, cleared: need <= 0 || ledger(s, bills, paid).pct >= need }))
  } catch {
    return (<>{top}<div className="card">Class status cannot be worked out yet. Please tell the school admin.</div></>)
  }
  const cleared = rows.filter((r) => r.cleared).length
  return (
    <>
      {top}
      <div className="card">
        {rooms.length > 1 ? <FilterSelect name="class" label="Class" shown={room.id} options={rooms.map((r) => [r.id, r.name] as [string, string])} /> : null}
        <p style={{ margin: rooms.length > 1 ? '12px 0 0' : 0 }}><b>{room.name}</b> · {term.name} · Cleared for the exam hall: <b>{cleared}</b> of {rows.length}{need > 0 ? <span className="hint"> · the school’s rule is {need}% of compulsory fees paid</span> : <span className="hint"> · the school has no fee rule for the exam hall</span>}</p>
        <div className="tw">
          <table>
            <thead><tr><th>Student</th><th>Exam hall</th></tr></thead>
            <tbody>
              {rows.map((r) => <tr key={r.id}><td>{r.name}</td><td>{r.cleared ? <span className="ok">● Cleared</span> : <span className="no">● Not cleared</span>}</td></tr>)}
              {!rows.length ? <tr><td colSpan={2} className="hint">No active students in this class.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
