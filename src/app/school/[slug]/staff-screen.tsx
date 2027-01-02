import { ExportLink } from '@/components/export-link'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { BankFields } from '@/components/bank-fields'
import { addStaff, setStaffStatus } from './actions'
import { Notice } from './notice'

type Kind = 'teacher' | 'accountant' | 'admin'
const SCREEN: Record<Kind, { title: string; one: string; page: string; roles: [string, string][]; job: string }> = {
  teacher: { title: 'Teachers', one: 'teacher', page: 'teach', job: 'Teacher', roles: [['teacher', 'Teacher'], ['house_staff', 'House master or mistress']] },
  accountant: { title: 'School Accountants/Bursars', one: 'accountant/bursar', page: 'acct', job: 'Accountant/Bursar', roles: [['accountant', 'Accountant/Bursar']] },
  admin: { title: 'Admins', one: 'admin', page: 'admins', job: 'Vice principal', roles: [['principal', 'Principal (one per school)'], ['vice_principal', 'Vice principal'], ['head_teacher', 'Head teacher (nursery & primary)']] },
}
const ROLE_NAME: Record<string, string> = { admin: 'School admin', principal: 'Principal', vice_principal: 'Vice principal', head_teacher: 'Head teacher', accountant: 'Accountant/Bursar', teacher: 'Teacher', house_staff: 'House master or mistress' }
const SECTION: Record<string, string> = { all: 'Whole school', nursery_primary: 'Nursery & Primary', secondary: 'Secondary' }

export async function StaffScreen({ slug, kind, error, app }: { slug: string; kind: Kind; error?: string; app?: string }) {
  const { supabase, school, canManage, canAdmin } = await getSchool(slug)
  // Coming from Admissions: an accepted staff application, whose details fill the "New" form.
  const { data: applied } = canAdmin && app && /^[0-9a-f-]{36}$/.test(app) ? await supabase.from('applications').select('id, name, wanted, phone, email').eq('school_id', school.id).eq('id', app).eq('kind', 'staff').eq('status', 'accepted').is('enrolled_staff_id', null).maybeSingle() : { data: null }
  const words = (applied?.name ?? '').split(/\s+/).filter(Boolean)
  const pre = applied ? { first_name: words[0] ?? '', surname: words.length > 1 ? words.slice(1).join(' ') : '', position: applied.wanted ?? '', phone: applied.phone ?? '', email: applied.email ?? '' } : null
  const screen = SCREEN[kind]
  const [{ data: staff }, { data: members }, { data: pay }, { data: rooms }] = await Promise.all([
    supabase.from('staff').select('id, user_id, title, surname, first_name, position, section, status').eq('school_id', school.id).eq('kind', kind).order('surname'),
    supabase.from('memberships').select('user_id, role').eq('school_id', school.id).eq('status', 'active'),
    supabase.from('staff_pay').select('staff_id, salary, pay_period').eq('school_id', school.id),
    supabase.from('classrooms').select('name, class_teacher_id, second_teacher_id').eq('school_id', school.id),
  ])
  const payOf = new Map((pay ?? []).map((p) => [p.staff_id, p]))
  return (
    <>
      <h2>{screen.title}</h2>
      <Notice error={error} />
      {pre && applied ? <div className="card ok" style={{ fontWeight: 400 }}><b>{applied.name}</b> was accepted{applied.wanted ? ` as ${applied.wanted}` : ''}. Press “+ New {screen.one}”: their name, role, phone and email are already filled in. Check them, choose their portal role and save.</div> : null}
      {canAdmin ? (
        <p>
          <Modal label={`+ New ${screen.one}`} title={`New ${screen.one}`} wide>
            <form action={addStaff}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="kind" value={kind} />
              {applied ? <input type="hidden" name="application" value={applied.id} /> : null}
              <div className="row">
                <div>
                  <label htmlFor="f1">Title</label>
                  <select id="f1" name="title">
                    {['', 'Mr', 'Mrs', 'Miss', 'Ms', 'Dr'].map((x) => <option key={x} value={x}>{x || '—'}</option>)}
                  </select>
                </div>
                <div><label htmlFor="f2">First name</label><input id="f2" name="first_name" type="text" defaultValue={pre?.first_name ?? ''} required /></div>
                <div><label htmlFor="f3">Surname</label><input id="f3" name="surname" type="text" defaultValue={pre?.surname ?? ''} required /></div>
              </div>
              <div className="row">
                <div><label htmlFor="f4">Role</label><input id="f4" name="position" type="text" defaultValue={pre?.position || screen.job} /></div>
                <div>
                  <label htmlFor="f5">Section</label>
                  <select id="f5" name="section">
                    {Object.entries(SECTION).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                  </select>
                </div>
                <div><label htmlFor="f6">Phone</label><input id="f6" name="phone" type="tel" defaultValue={pre?.phone ?? ''} /></div>
              </div>
              <label htmlFor="f7">Home address</label>
              <input id="f7" name="address" type="text" />
              <label>Portal roles (tick every role this person holds)</label>
              {screen.roles.map(([value, text], i) => (
                <label key={value} className="chk"><input type="checkbox" name="roles" value={value} defaultChecked={i === 0 && kind !== 'admin'} /> {text}</label>
              ))}
              <div className="row">
                <div><label htmlFor="f8">Email (used to sign in)</label><input id="f8" name="email" type="email" defaultValue={pre?.email ?? ''} /></div>
                <div><label htmlFor="f9">Starting password (8 or more characters)</label><input id="f9" name="password" type="text" minLength={8} autoComplete="off" /></div>
              </div>
              <p className="hint">A portal role needs an email and a starting password. Untick the roles to keep a record with no sign-in.</p>
              <div className="row">
                <div><label htmlFor="f10">Salary (₦)</label><input id="f10" name="salary" type="number" min={0} step="0.01" /></div>
                <div>
                  <label htmlFor="f11">Paid every</label>
                  <select id="f11" name="pay_period" defaultValue="month">
                    <option value="week">Week</option>
                    <option value="month">Month</option>
                    <option value="year">Year</option>
                  </select>
                </div>
                <div><label htmlFor="f12">Tax ID (optional)</label><input id="f12" name="tax_id" type="text" /></div>
              </div>
              <p style={{ margin: '12px 0 0' }}><b>Bank account for salary (optional)</b></p>
              <BankFields id="st" />
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
            </form>
          </Modal>
        </p>
      ) : null}
      {canManage ? <p><ExportLink slug={slug} what="staff" query={{ kind }} /></p> : null}
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Name</th><th>Role</th><th>Section</th><th>Other roles</th><th>Sign-in</th>{canAdmin ? <th>Salary</th> : null}<th></th></tr>
            </thead>
            <tbody>
              {(staff ?? []).map((s) => {
                const roles = (members ?? []).filter((m) => s.user_id && m.user_id === s.user_id).map((m) => m.role as string)
                const other = [
                  ...(rooms ?? []).filter((r) => r.class_teacher_id === s.id || r.second_teacher_id === s.id).map((r) => `Class teacher of ${r.name}`),
                  ...roles.filter((r) => r !== kind).map((r) => ROLE_NAME[r] ?? r),
                ]
                const p = payOf.get(s.id)
                return (
                  <tr key={s.id}>
                    <td>{[s.title ? `${s.title}.` : '', s.first_name, s.surname].filter(Boolean).join(' ')}{s.status === 'inactive' ? <span className="hint"> (switched off)</span> : null}</td>
                    <td>{s.position}</td>
                    <td>{SECTION[s.section] ?? s.section}</td>
                    <td>{other.join(', ') || '—'}</td>
                    <td>{s.user_id ? <span className="ok">Yes</span> : 'No'}</td>
                    {canAdmin ? <td>{p ? `₦${Number(p.salary).toLocaleString('en-NG')} / ${p.pay_period}` : '—'}</td> : null}
                    <td>
                      {canManage ? <><Link href={`/school/${slug}/staff/${s.id}`}>Edit</Link>{!roles.includes('admin') ? ' · ' : ''}</> : null}
                      {canManage && !roles.includes('admin') ? (
                        <form action={setStaffStatus}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="page" value={screen.page} />
                          <input type="hidden" name="id" value={s.id} />
                          <input type="hidden" name="status" value={s.status === 'active' ? 'inactive' : 'active'} />
                          <button className="lnk">{s.status === 'active' ? 'Switch off' : 'Switch on'}</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!staff?.length ? <tr><td colSpan={canAdmin ? 7 : 6} className="hint">Nobody here yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
