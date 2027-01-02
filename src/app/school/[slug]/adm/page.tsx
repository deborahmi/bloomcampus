import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { siteOrigin } from '@/lib/origin'
import { admissionOpen, positionsOf, prefsOf } from '@/lib/admissions'
import { ExportLink } from '@/components/export-link'
import { addPosition, decideApplication, deleteApplication, removePosition, setAdmissions } from '../branding'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }
const age = (born: string | null) => (born ? Math.floor((Date.now() - new Date(born).getTime()) / 31557600000) : null)

export default async function Admissions({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, canAdmin } = await getSchool(slug)
  if (!canManage) return (<><h2>Admissions</h2><div className="card">Only the school’s management can see applications.</div></>)
  const [{ data: prof }, { data: apps }, origin] = await Promise.all([
    supabase.from('schools').select('profile').eq('id', school.id).single(),
    supabase.from('applications').select('id, kind, name, wanted, gender, date_of_birth, guardian_name, phone, email, note, status, enrolled_student_id, enrolled_staff_id, created_at').eq('school_id', school.id).order('created_at', { ascending: false }).limit(1000),
    siteOrigin(),
  ])
  const p = (prof?.profile ?? {}) as Record<string, unknown>
  const open = admissionOpen(p, new Date().toISOString().slice(0, 10))
  const positions = positionsOf(p)
  const act = (id: string, status: string, label: string) => (
    <form action={decideApplication}>
      <input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} />
      <button className="lnk">{label}</button>
    </form>
  )
  return (
    <>
      <h2>Admissions</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <p><ExportLink slug={slug} what="adm" /></p>
      <form action={setAdmissions} className="card">
        <input type="hidden" name="slug" value={slug} />
        <fieldset disabled={!canAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
          <label className="chk"><input type="checkbox" name="admS" defaultChecked={p.admS === true} /> Admitting students</label>
          <label className="chk"><input type="checkbox" name="admF" defaultChecked={p.admF === true} /> Admitting staff</label>
          {canAdmin ? <p style={{ margin: '10px 0 0' }}><button className="btn">Save</button></p> : null}
        </fieldset>
        <p className="hint" style={{ margin: '10px 0 0' }}>Visitors can only apply for what is open on your public portfolio: {origin}/s/{slug}{p.admS === true && !open.student ? <> · <b className="no">Student applications are closed because the deadline ({prefsOf(p).admDeadline}) has passed.</b> Change it under Preference.</> : null}</p>
      </form>
      <div className="card">
        <b>Applications</b>
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th>Type</th><th>Detail</th><th>Contact</th><th>Received</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {(apps ?? []).map((a) => (
                <tr key={a.id}>
                  <td>{a.name}</td>
                  <td>{a.kind === 'student' ? 'Student' : 'Staff'}</td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 360 }}>{[a.wanted, a.gender, age(a.date_of_birth) !== null ? `age ${age(a.date_of_birth)}` : null, a.guardian_name ? `Guardian: ${a.guardian_name}` : null, a.note].filter(Boolean).join(' · ')}</td>
                  <td>{a.phone}{a.email ? <><br /><span className="hint">{a.email}</span></> : null}</td>
                  <td>{a.created_at.slice(0, 10)}</td>
                  <td>{a.enrolled_student_id ? <span className="ok">Enrolled ✓</span> : a.enrolled_staff_id ? <span className="ok">Added to staff ✓</span> : a.status === 'accepted' ? <span className="ok">Accepted</span> : a.status === 'declined' ? <span className="no">Declined</span> : 'Pending'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      {a.kind === 'staff' && a.status === 'accepted' && !a.enrolled_staff_id ? <Link className="btn g" style={{ padding: '2px 10px' }} href={`/school/${slug}/teach?app=${a.id}`}>Add as staff</Link> : null}
                      {a.kind === 'student' && a.status === 'accepted' && !a.enrolled_student_id ? <Link className="btn g" style={{ padding: '2px 10px' }} href={`/school/${slug}/students?app=${a.id}`}>Add as student</Link> : null}
                      {a.status !== 'accepted' ? act(a.id, 'accepted', 'Accept') : null}
                      {a.status !== 'declined' ? act(a.id, 'declined', 'Decline') : null}
                      {a.status !== 'pending' ? act(a.id, 'pending', 'Undo') : null}
                      <form action={deleteApplication}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="id" value={a.id} /><button className="lnk" aria-label={`Remove the application from ${a.name}`}>✕</button></form>
                    </div>
                  </td>
                </tr>
              ))}
              {!apps?.length ? <tr><td colSpan={7} className="hint">No applications yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>After accepting a student’s application, press “Add as student”: the student form opens with their details filled in. For accepted staff, press “Add as staff”: the new-teacher form opens with their details filled in.</p>
      </div>
      <div className="card">
        <b>Available staff positions</b>
        <p className="hint" style={{ margin: '2px 0 8px' }}>Applicants pick from this list on your public page. With no positions listed, they type the position themselves.</p>
        {positions.map((name) => (
          <form key={name} action={removePosition} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', margin: '0 12px 6px 0' }}>
            <input type="hidden" name="slug" value={slug} /><input type="hidden" name="position" value={name} />
            <span>{name}</span>{canAdmin ? <button className="lnk" aria-label={`Remove ${name}`}>✕</button> : null}
          </form>
        ))}
        {canAdmin ? (
          <form action={addPosition} style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <input type="hidden" name="slug" value={slug} />
            <input name="position" type="text" maxLength={60} aria-label="New position" placeholder="Mathematics Teacher" style={{ flex: 1, minWidth: 200 }} required />
            <button className="btn g">Add position</button>
          </form>
        ) : null}
      </div>
    </>
  )
}
