import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { BankFields } from '@/components/bank-fields'
import { saveStaff } from '../../actions'
import { saveStaffPhoto } from '../../me'
import { photoUrl } from '@/lib/photos'
import { Notice } from '../../notice'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string; ok?: string }> }
const ROLES: [string, string][] = [['teacher', 'Teacher'], ['house_staff', 'House master or mistress'], ['accountant', 'Accountant/Bursar'], ['principal', 'Principal (one per school)'], ['vice_principal', 'Vice principal'], ['head_teacher', 'Head teacher (nursery & primary)']]
const PAGE: Record<string, [string, string]> = { teacher: ['teach', 'Teachers'], accountant: ['acct', 'School Accountants/Bursars'], admin: ['admins', 'Admins'] }

export default async function EditStaff({ params, searchParams }: Props) {
  const { slug, id } = await params
  const { error, ok } = await searchParams
  const { supabase, school, canManage, canAdmin, canFinance } = await getSchool(slug)
  const { data: s } = await supabase.from('staff').select('id, user_id, title, surname, first_name, phone, email, address, position, section, kind, photo_path').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!s || !canManage) redirect(`/school/${slug}/teach`)
  const [{ data: members }, { data: pay }] = await Promise.all([
    s.user_id ? supabase.from('memberships').select('role').eq('school_id', school.id).eq('user_id', s.user_id).eq('status', 'active') : Promise.resolve({ data: [] as { role: string }[] }),
    supabase.from('staff_pay').select('salary, pay_period, tax_id, bank_name, account_number, account_name').eq('staff_id', s.id).maybeSingle(),
  ])
  const has = (members ?? []).map((m) => m.role as string)
  const [back, list] = PAGE[s.kind] ?? PAGE.teacher
  const face = await photoUrl(s.photo_path)
  return (
    <>
      <h2>Edit {s.first_name} {s.surname}</h2>
      <p><Link href={`/school/${slug}/${back}`}>← {list}</Link></p>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      <form action={saveStaffPhoto} className="card" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={s.id} />
        {/* eslint-disable-next-line @next/next/no-img-element -- a private photo behind a one-hour link */}
        {face ? <img src={face} alt="" style={{ width: 72, height: 72, objectFit: 'cover', borderRadius: 10 }} /> : <div aria-hidden style={{ width: 72, height: 72, borderRadius: 10, background: 'var(--bg)', display: 'grid', placeItems: 'center', fontSize: 28 }}>👤</div>}
        <div>
          <label htmlFor="sp-f">Passport photo (JPG, PNG or WebP, up to 2 MB)</label>
          <input id="sp-f" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
        </div>
        <button className="btn g">{face ? 'Replace photo' : 'Add photo'}</button>
      </form>
      <form action={saveStaff} className="card">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={s.id} />
        <div className="row">
          <div>
            <label htmlFor="e1">Title</label>
            <select id="e1" name="title" defaultValue={s.title ?? ''}>{['', 'Mr', 'Mrs', 'Miss', 'Ms', 'Dr'].map((x) => <option key={x} value={x}>{x || '—'}</option>)}</select>
          </div>
          <div><label htmlFor="e2">First name</label><input id="e2" name="first_name" type="text" defaultValue={s.first_name} required /></div>
          <div><label htmlFor="e3">Surname</label><input id="e3" name="surname" type="text" defaultValue={s.surname} required /></div>
        </div>
        <div className="row">
          <div><label htmlFor="e4">Role</label><input id="e4" name="position" type="text" defaultValue={s.position} /></div>
          <div>
            <label htmlFor="e5">Listed under</label>
            <select id="e5" name="kind" defaultValue={s.kind}>
              <option value="teacher">Teachers</option>
              <option value="accountant">School Accountants/Bursars</option>
              <option value="admin">Admins</option>
            </select>
          </div>
          <div>
            <label htmlFor="e6">Section</label>
            <select id="e6" name="section" defaultValue={s.section}>
              <option value="all">Whole school</option>
              <option value="nursery_primary">Nursery &amp; Primary</option>
              <option value="secondary">Secondary</option>
            </select>
          </div>
        </div>
        <div className="row">
          <div><label htmlFor="e7">Phone</label><input id="e7" name="phone" type="tel" defaultValue={s.phone ?? ''} /></div>
          <div><label htmlFor="e8">Email</label><input id="e8" name="email" type="email" defaultValue={s.email ?? ''} /></div>
        </div>
        <label htmlFor="e9">Home address</label>
        <input id="e9" name="address" type="text" defaultValue={s.address ?? ''} />
        {canAdmin ? (
          <>
            <input type="hidden" name="roles_shown" value="1" />
            <p style={{ margin: '14px 0 0' }}><b>Portal roles</b> <span className="hint">· {s.user_id ? 'has a sign-in' : 'no sign-in yet'}{has.includes('admin') ? ' · is a school admin' : ''}</span></p>
            <p className="hint" style={{ margin: '2px 0 4px' }}>Tick every role this person holds. They see the pages of all their roles when they sign in.</p>
            {ROLES.map(([value, text]) => (
              <label key={value} className="chk"><input type="checkbox" name="roles" value={value} defaultChecked={has.includes(value)} /> {text}</label>
            ))}
            <label htmlFor="e10">{s.user_id ? 'New password (leave empty to keep the current one)' : 'Starting password (8 or more characters; needed with the email above to create a sign-in)'}</label>
            <input id="e10" name="password" type="text" minLength={8} autoComplete="off" />
          </>
        ) : null}
        {canFinance ? (
          <>
            <p style={{ margin: '14px 0 0' }}><b>Salary</b></p>
            <div className="row">
              <div><label htmlFor="e11">Salary (₦)</label><input id="e11" name="salary" type="number" min={0} step="0.01" defaultValue={pay ? Number(pay.salary) : ''} /></div>
              <div>
                <label htmlFor="e12">Paid every</label>
                <select id="e12" name="pay_period" defaultValue={pay?.pay_period ?? 'month'}>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                  <option value="year">Year</option>
                </select>
              </div>
              <div><label htmlFor="e13">Tax ID (optional)</label><input id="e13" name="tax_id" type="text" defaultValue={pay?.tax_id ?? ''} /></div>
            </div>
            <p style={{ margin: '12px 0 0' }}><b>Bank account for salary (optional)</b></p>
            <BankFields id="es" value={pay} />
          </>
        ) : null}
        <p style={{ margin: '14px 0 0' }}><button className="btn">Save</button></p>
      </form>
    </>
  )
}
