import { getSchool } from '@/lib/school'
import { btn, card, field, ghost, label } from '@/lib/ui'
import { addStaff, setStaffStatus } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }

const ROLES: [string, string][] = [
  ['principal', 'Principal'], ['vice_principal', 'Vice principal'], ['head_teacher', 'Head teacher'],
  ['accountant', 'Accountant'], ['teacher', 'Teacher'], ['house_staff', 'House master or mistress'],
]
const ROLE_NAME: Record<string, string> = { ...Object.fromEntries(ROLES), admin: 'School admin' }
const naira = (n: number) => `₦${Number(n).toLocaleString('en-NG')}`

export default async function Staff({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage, canAdmin } = await getSchool(slug)
  const [{ data: staff }, { data: members }, { data: pay }] = await Promise.all([
    supabase.from('staff').select('id, user_id, title, surname, first_name, phone, email, position, status').eq('school_id', school.id).order('surname'),
    supabase.from('memberships').select('user_id, role').eq('school_id', school.id).eq('status', 'active'),
    supabase.from('staff_pay').select('staff_id, salary, pay_period').eq('school_id', school.id),
  ])
  const rolesOf = (userId: string | null) => (members ?? []).filter((m) => userId && m.user_id === userId).map((m) => ROLE_NAME[m.role] ?? m.role)
  const payOf = new Map((pay ?? []).map((p) => [p.staff_id, p]))
  return (
    <>
      <h1 className="text-lg font-semibold">Staff ({staff?.length ?? 0})</h1>
      <Notice error={error} />
      <ul className="flex flex-col gap-3">
        {(staff ?? []).map((s) => {
          const roles = rolesOf(s.user_id)
          const p = payOf.get(s.id)
          return (
            <li key={s.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div>
                <div className="font-medium">
                  {[s.title, s.surname, s.first_name].filter(Boolean).join(' ')}
                  {s.status === 'inactive' ? <span className="ml-2 text-xs opacity-70">Switched off</span> : null}
                </div>
                <div className="text-sm opacity-70">
                  {s.position}
                  {roles.length ? ` · can sign in as: ${roles.join(', ')}` : ' · no sign-in'}
                  {s.phone ? ` · ${s.phone}` : ''}
                  {s.email ? ` · ${s.email}` : ''}
                  {p ? ` · ${naira(p.salary)} a ${p.pay_period}` : ''}
                </div>
              </div>
              {canManage && !roles.includes('School admin') ? (
                <form action={setStaffStatus}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="status" value={s.status === 'active' ? 'inactive' : 'active'} />
                  <button className={ghost}>{s.status === 'active' ? 'Switch off' : 'Switch on'}</button>
                </form>
              ) : null}
            </li>
          )
        })}
      </ul>
      {canAdmin ? (
        <form action={addStaff} className={`${card} grid gap-3 sm:grid-cols-3`}>
          <h2 className="font-semibold sm:col-span-3">Add a member of staff</h2>
          <input type="hidden" name="slug" value={slug} />
          <label className={label}>
            Title
            <select name="title" className={field}>
              {['', 'Mr', 'Mrs', 'Miss', 'Ms', 'Dr'].map((x) => (
                <option key={x} value={x}>{x || 'None'}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Surname
            <input name="surname" required className={field} />
          </label>
          <label className={label}>
            First name
            <input name="first_name" required className={field} />
          </label>
          <label className={label}>
            Phone
            <input name="phone" type="tel" className={field} />
          </label>
          <label className={label}>
            Job title
            <input name="position" defaultValue="Teacher" className={field} />
          </label>
          <label className={label}>
            Section
            <select name="section" className={field}>
              <option value="all">Whole school</option>
              <option value="nursery_primary">Nursery and primary</option>
              <option value="secondary">Secondary</option>
            </select>
          </label>
          <label className={`${label} sm:col-span-3`}>
            Home address
            <input name="address" className={field} />
          </label>
          <fieldset className="flex flex-wrap gap-x-5 gap-y-2 text-sm sm:col-span-3">
            <legend className="mb-1">Roles (tick every role this person holds)</legend>
            {ROLES.map(([value, text]) => (
              <label key={value} className="flex items-center gap-2">
                <input type="checkbox" name="roles" value={value} /> {text}
              </label>
            ))}
          </fieldset>
          <label className={label}>
            Email (needed for a sign-in)
            <input name="email" type="email" className={field} />
          </label>
          <label className={`${label} sm:col-span-2`}>
            Starting password (8 characters or more; leave empty for no sign-in)
            <input name="password" type="text" minLength={8} autoComplete="off" className={field} />
          </label>
          <label className={label}>
            Salary (₦)
            <input name="salary" type="number" min={0} step="0.01" className={field} />
          </label>
          <label className={label}>
            Paid every
            <select name="pay_period" defaultValue="month" className={field}>
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
            </select>
          </label>
          <label className={label}>
            Tax ID (optional)
            <input name="tax_id" className={field} />
          </label>
          <label className={`${label} sm:col-span-3`}>
            Bank details (optional)
            <input name="bank_details" placeholder="Bank, account name, account number" className={field} />
          </label>
          <div className="sm:col-span-3">
            <button className={btn}>Add staff</button>
          </div>
        </form>
      ) : null}
    </>
  )
}
