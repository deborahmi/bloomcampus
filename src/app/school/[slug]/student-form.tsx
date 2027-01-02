import { AdmissionField } from './admission-field'
import { numberSeries } from '@/lib/admission-no'
import { saveStudent } from './actions'
import { cap } from '@/lib/plans'

type Room = { id: string; name: string; level: string; stream: string | null }
type Parent = { id: string; name: string; phone: string | null }
export type StudentRow = { id: string; admission_no: string; surname: string; first_name: string; other_name: string | null; gender: string; date_of_birth: string | null; classroom_id: string; parent_id: string; residence: string; status: string; address: string | null; user_id: string | null }

export type Prefill = { surname: string; first_name: string; other_name: string; gender: string; date_of_birth: string; classroom_id: string; parent_name: string; parent_phone: string; application: string }

export function StudentForm({ slug, rooms, parents, boarding, student, nextBy, prefill }: { slug: string; rooms: Room[]; parents: Parent[]; boarding: string; student?: StudentRow; nextBy?: Record<string, string>; prefill?: Prefill }) {
  // An accepted application fills the boxes in, but it is still a new student: nothing is saved until Save is pressed.
  const s = student
  const f = student ?? prefill
  const levels = [...new Set(rooms.map((r) => r.level))]
  return (
    <form action={saveStudent}>
      <input type="hidden" name="slug" value={slug} />
      {s ? <input type="hidden" name="id" value={s.id} /> : null}
      {prefill ? <input type="hidden" name="application" value={prefill.application} /> : null}
      <div className="row">
        {s || !nextBy ? <div><label htmlFor="s1">Admission number</label><input id="s1" name="admission_no" type="text" defaultValue={s?.admission_no ?? ''} required /></div> : <AdmissionField next={nextBy} levelOf={Object.fromEntries(rooms.map((r) => [r.id, r.level]))} start={f?.classroom_id ? nextBy[numberSeries(rooms.find((r) => r.id === f.classroom_id)?.level ?? '')] ?? '' : ''} />}
        {boarding === 'both' ? (
          <div>
            <label htmlFor="s2">Day or boarding</label>
            <select id="s2" name="residence" defaultValue={s?.residence ?? 'day'}>
              <option value="day">Day</option>
              <option value="boarding">Boarding</option>
            </select>
          </div>
        ) : null}
      </div>
      <label htmlFor="s3">Home address</label>
      <input id="s3" name="address" type="text" defaultValue={s?.address ?? ''} />
      <div className="row">
        <div><label htmlFor="s4">Surname</label><input id="s4" name="surname" type="text" defaultValue={f?.surname ?? ''} required /></div>
        <div><label htmlFor="s5">First name</label><input id="s5" name="first_name" type="text" defaultValue={f?.first_name ?? ''} required /></div>
        <div><label htmlFor="s6">Other name</label><input id="s6" name="other_name" type="text" defaultValue={f?.other_name ?? ''} /></div>
      </div>
      <div className="row">
        <div>
          <label htmlFor="s7">Gender</label>
          <select id="s7" name="gender" defaultValue={f?.gender ?? 'Female'}>
            <option>Female</option>
            <option>Male</option>
          </select>
        </div>
        <div><label htmlFor="s8">Date of birth</label><input id="s8" name="date_of_birth" type="date" defaultValue={f?.date_of_birth ?? ''} /></div>
        <div>
          <label htmlFor="s9">Status</label>
          <select id="s9" name="status" defaultValue={s?.status ?? 'active'}>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>
      <label htmlFor="s10">Class</label>
      <select id="s10" name="classroom_id" defaultValue={f?.classroom_id ?? ''} required>
        <option value="">Choose a class</option>
        {levels.map((l) => (
          <optgroup key={l} label={cap(l)}>
            {rooms.filter((r) => r.level === l).map((r) => <option key={r.id} value={r.id}>{r.name}{r.stream ? ` (${r.stream})` : ''}</option>)}
          </optgroup>
        ))}
      </select>
      <label htmlFor="s11">Parent / guardian (required)</label>
      <select id="s11" name="parent_id" defaultValue={s?.parent_id ?? ''}>
        <option value="">+ New parent (type below)</option>
        {parents.map((p) => <option key={p.id} value={p.id}>{p.name}{p.phone ? ` · ${p.phone}` : ''}</option>)}
      </select>
      <div className="row">
        <div><label htmlFor="s12">New parent name</label><input id="s12" name="parent_name" type="text" defaultValue={prefill?.parent_name ?? ''} /></div>
        <div><label htmlFor="s13">New parent phone</label><input id="s13" name="parent_phone" type="tel" defaultValue={prefill?.parent_phone ?? ''} /></div>
      </div>
      <label htmlFor="s14">{s?.user_id ? 'New portal password (leave empty to keep the current one)' : 'Portal password (8 or more characters; leave empty for no sign-in yet)'}</label>
      <input id="s14" name="password" type="text" minLength={8} autoComplete="off" />
      <p className="hint">The student signs in with the school, this admission number and this password. Parents use the same sign-in.</p>
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )
}
