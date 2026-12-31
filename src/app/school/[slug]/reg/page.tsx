import { getSchool } from '@/lib/school'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { isCompulsory, sections, type Group, type Offer } from '@/lib/registration'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { ChoiceFields } from '@/components/choice-fields'
import { deleteGroup, resetRegistration, saveGroup, saveLimits, saveSubjectTypes, verifyRegistration } from '../registration'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string; student?: string }> }
const STATUS: Record<string, string> = { none: 'Not submitted', submitted: 'Submitted', verified: 'Verified' }

export default async function VerifyRegistration({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const scope = await classScope(slug)
  const title = <h2>Verify Subject Registration</h2>
  if (!scope.all && !scope.rooms.length) return (<>{title}<div className="card">{NOT_CLASS_TEACHER}</div></>)
  const [{ data: everyRoom }, { data: subjects }, { data: groupRows }] = await Promise.all([
    supabase.from('classrooms').select('id, name, level, subject_choice, min_subjects').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('subjects').select('id, name, elective, group_id, status').eq('school_id', school.id).order('name'),
    supabase.from('subject_groups').select('id, name, pick_one, sort_order').eq('school_id', school.id).order('sort_order').order('name'),
  ])
  const groups = (groupRows ?? []) as Group[]
  const groupName = new Map(groups.map((g) => [g.id, g.name]))
  const rooms = (everyRoom ?? []).filter((r) => r.subject_choice && (scope.all || scope.rooms.includes(r.id)))
  const room = rooms.find((r) => r.id === q.class) ?? rooms[0]
  const keep = (<><input type="hidden" name="slug" value={slug} /><input type="hidden" name="class" value={room?.id ?? ''} /><input type="hidden" name="student" value={q.student ?? ''} /></>)
  const tools = canManage ? (
    <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <Modal label="Classes and limits" title="Classes that register subjects" className="btn g" wide>
        <form action={saveLimits}>
          {keep}
          <p className="hint" style={{ margin: 0 }}>Tick the classes where students choose their subjects (usually senior secondary), and set the fewest subjects a student there may register. Leave the number empty for no minimum.</p>
          <div className="tw">
            <table>
              <thead><tr><th>Class</th><th>Students register</th><th>Minimum subjects</th></tr></thead>
              <tbody>
                {(everyRoom ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>{r.name}</td>
                    <td><input type="checkbox" name={`c:${r.id}`} defaultChecked={r.subject_choice} aria-label={`Students in ${r.name} register subjects`} style={{ width: 'auto' }} /></td>
                    <td><input type="number" name={`m:${r.id}`} min={1} max={40} defaultValue={r.min_subjects ?? ''} aria-label={`Minimum subjects for ${r.name}`} style={{ width: 100 }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
        </form>
      </Modal>
      <Modal label="+ Create new group" title="Create a new group" className="btn g" wide>
        <form action={saveGroup}>
          {keep}
          <p className="hint" style={{ margin: 0 }}>Group subjects any way your school likes, for example by department or by option block.</p>
          <label htmlFor="ng-n">Group name</label>
          <input id="ng-n" name="name" type="text" placeholder="Core, Science, Group A…" required />
          <label className="chk"><input type="checkbox" name="pick_one" /> Students choose only one subject from this group</label>
          <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
            <legend style={{ fontWeight: 600 }}>Subjects in this group</legend>
            <div style={{ maxHeight: 240, overflow: 'auto' }}>
              {(subjects ?? []).map((s) => <label key={s.id} className="chk"><input type="checkbox" name="subject" value={s.id} /> {s.name} <span className="hint">{s.group_id ? `now in ${groupName.get(s.group_id) ?? 'a group'}` : 'not in a group yet'}</span></label>)}
            </div>
          </fieldset>
          <p style={{ margin: '12px 0 0' }}><button className="btn">Create group</button></p>
        </form>
      </Modal>
      <Modal label="Groups and electives" title="Each subject’s group and type" className="btn g" wide>
        <form action={saveSubjectTypes}>
          {keep}
          <p className="hint" style={{ margin: 0 }}>A subject that is not ticked Elective is compulsory for every student whose class takes it. Subjects in a “choose one” group are chosen one at a time, so Elective does not apply to them.</p>
          <div className="tw">
            <table>
              <thead><tr><th>Subject</th><th>Group</th><th>Elective</th></tr></thead>
              <tbody>
                {(subjects ?? []).map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>
                      <select name={`g:${s.id}`} defaultValue={s.group_id ?? ''} aria-label={`Group for ${s.name}`}>
                        <option value="">— none —</option>
                        {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.pick_one ? ' (choose one)' : ''}</option>)}
                      </select>
                    </td>
                    <td><input type="checkbox" name={`e:${s.id}`} defaultChecked={s.elective} aria-label={`${s.name} is elective`} style={{ width: 'auto' }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
        </form>
        {groups.length ? (
          <>
            <p style={{ margin: '16px 0 4px' }}><b>Your groups</b></p>
            {groups.map((g) => (
              <form key={g.id} action={deleteGroup} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                {keep}
                <input type="hidden" name="id" value={g.id} />
                <span>{g.name}{g.pick_one ? ' (choose one)' : ''}</span>
                <button className="lnk" aria-label={`Remove group ${g.name}`}>✕ Remove</button>
              </form>
            ))}
          </>
        ) : null}
      </Modal>
    </p>
  ) : null
  const top = (
    <>
      {title}
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      {tools}
      <div className="note">Students register in their own portal. Check the combination, correct it if needed, then verify. Once verified, the student appears only in the subjects they registered.</div>
    </>
  )
  if (!room) return (<>{top}<div className="card">{canManage ? 'No class registers subjects yet. Press “Classes and limits” and tick the classes where students choose their subjects.' : 'Your class does not register subjects.'}</div></>)
  const [{ data: students }, { data: taught }, { data: regs }] = await Promise.all([
    supabase.from('students').select('id, surname, first_name').eq('school_id', school.id).eq('classroom_id', room.id).eq('status', 'active').order('surname').order('first_name'),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', room.id),
    supabase.from('subject_registrations').select('student_id, status').eq('school_id', school.id).eq('classroom_id', room.id),
  ])
  const of = new Map((subjects ?? []).map((s) => [s.id, s]))
  const offers: Offer[] = (taught ?? []).filter((x) => of.get(x.subject_id)?.status === 'active').map((x) => ({ id: x.id, subject_id: x.subject_id, name: of.get(x.subject_id)!.name, elective: of.get(x.subject_id)!.elective, group_id: of.get(x.subject_id)!.group_id }))
  const status = new Map((regs ?? []).map((r) => [r.student_id, r.status as string]))
  const count = (s: string) => (students ?? []).filter((x) => (status.get(x.id) ?? 'none') === s).length
  const pupil = (students ?? []).find((s) => s.id === q.student) ?? (students ?? []).find((s) => status.get(s.id) === 'submitted') ?? students?.[0]
  const { data: picks } = pupil ? await supabase.from('student_subjects').select('class_subject_id').eq('student_id', pupil.id) : { data: [] }
  const state = pupil ? status.get(pupil.id) ?? 'none' : 'none'
  return (
    <>
      {top}
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" shown={room.id} options={rooms.map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="student" label="Student" shown={pupil?.id} options={(students ?? []).map((s) => [s.id, `${s.first_name} ${s.surname} — ${STATUS[status.get(s.id) ?? 'none']}`] as [string, string])} />
        </div>
        <p style={{ margin: '12px 0 0' }}>{room.name}: <b>{count('verified')}</b> verified · <b>{count('submitted')}</b> waiting · <b>{count('none')}</b> not submitted{room.min_subjects ? <> · minimum <b>{room.min_subjects}</b> subjects</> : null}</p>
      </div>
      {!pupil ? <div className="card">No active students in {room.name}.</div> : !offers.length ? <div className="card">{room.name} has no subjects yet. Add them under Academics, then Subjects.</div> : (
        <form action={verifyRegistration} className="card" key={pupil.id}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="class" value={room.id} />
          <input type="hidden" name="student" value={pupil.id} />
          <b>{pupil.first_name} {pupil.surname}: <span className={state === 'verified' ? 'ok' : undefined}>{STATUS[state]}</span></b>
          <ChoiceFields list={sections(offers, groups)} compulsory={offers.filter((o) => isCompulsory(o, groups)).map((o) => o.id)} picked={(picks ?? []).map((p) => p.class_subject_id)} min={room.min_subjects} />
          <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn">Save and verify</button>
            {state !== 'none' ? <button className="btn g" formAction={resetRegistration}>Reset so the student registers again</button> : null}
          </p>
        </form>
      )}
    </>
  )
}
