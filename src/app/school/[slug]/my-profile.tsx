import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { photoUrl } from '@/lib/photos'
import { naira } from '@/lib/plans'
import { PERIOD, SECTION } from '@/lib/payroll'
import { changeMyPassword, saveMyStaffProfile, saveMyStudentProfile } from './me'
import { Notice } from './notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

function Photo({ url, name }: { url: string | null; name: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a short-lived private link, so it cannot go through the image optimiser
  return url ? <img src={url} alt={`Passport photo of ${name}`} width={96} height={96} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 12, border: '1px solid var(--ln)' }} /> : <div aria-hidden="true" style={{ width: 96, height: 96, borderRadius: 12, border: '1px dashed var(--ln)', display: 'grid', placeItems: 'center', fontSize: 34 }}>👤</div>
}
const fixed = (label: string, value: React.ReactNode) => (<><label>{label}</label><p style={{ margin: '2px 0 8px' }}>{value || '—'}</p></>)

// "My profile" for whoever is signed in: a staff member's details, or a student's.
export function myProfile(page: string) {
  return async function MyProfile({ params, searchParams }: Props) {
    const { slug } = await params
    const q = await searchParams
    const { supabase, school, userId, email } = await getSchool(slug)
    const top = (<><h2>My profile</h2><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</>)
    const { data: staff } = await supabase.from('staff').select('id, title, surname, first_name, phone, email, address, position, section, photo_path').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
    if (staff) {
      const [{ data: classes }, { data: taught }, { data: subjects }, { data: rooms }] = await Promise.all([
        supabase.from('classrooms').select('name').eq('school_id', school.id).or(`class_teacher_id.eq.${staff.id},second_teacher_id.eq.${staff.id}`).order('name'),
        supabase.from('class_subjects').select('classroom_id, subject_id').eq('school_id', school.id).eq('teacher_id', staff.id),
        supabase.from('subjects').select('id, name').eq('school_id', school.id),
        supabase.from('classrooms').select('id, name').eq('school_id', school.id),
      ])
      // A person's own pay is theirs to see, though the pay table is otherwise for the admin and accountant.
      let pay: { salary: number; pay_period: string; tax_id: string | null; bank_name: string | null; account_number: string | null; account_name: string | null } | null = null
      try { pay = (await createAdminClient().from('staff_pay').select('salary, pay_period, tax_id, bank_name, account_number, account_name').eq('school_id', school.id).eq('staff_id', staff.id).maybeSingle()).data } catch { /* shown as not set */ }
      const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
      const roomName = new Map((rooms ?? []).map((r) => [r.id, r.name as string]))
      const name = `${staff.first_name} ${staff.surname}`
      return (
        <>
          {top}
          <div className="card">
            <b>Your roles</b>
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, listStyle: 'disc' }}>
              <li>{staff.position}</li>
              {(classes ?? []).map((c) => <li key={c.name}>Class teacher of {c.name}</li>)}
              {(taught ?? []).map((x) => <li key={`${x.classroom_id}${x.subject_id}`}>{subjectName.get(x.subject_id) ?? 'Subject'} in {roomName.get(x.classroom_id) ?? 'a class'}</li>)}
            </ul>
          </div>
          <form action={saveMyStaffProfile} className="card">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="page" value={page} />
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <Photo url={await photoUrl(staff.photo_path)} name={name} />
              <div style={{ flex: 1, minWidth: 200 }}><label htmlFor="mp-ph">Passport photo</label><input id="mp-ph" name="photo" type="file" accept="image/jpeg,image/png,image/webp" /><p className="hint" style={{ margin: '4px 0 0' }}>JPG, PNG or WebP, up to 2 MB.</p></div>
            </div>
            <div className="row">
              <div><label htmlFor="mp-t">Title</label><select id="mp-t" name="title" defaultValue={staff.title ?? ''}><option value="">—</option>{['Mr', 'Mrs', 'Miss', 'Ms', 'Dr', 'Pastor', 'Rev', 'Alhaji', 'Alhaja'].map((x) => <option key={x}>{x}</option>)}</select></div>
              <div><label htmlFor="mp-s">Surname</label><input id="mp-s" name="surname" type="text" defaultValue={staff.surname} autoComplete="family-name" required /></div>
              <div><label htmlFor="mp-f">First name</label><input id="mp-f" name="first_name" type="text" defaultValue={staff.first_name} autoComplete="given-name" required /></div>
            </div>
            <div className="row">
              <div><label htmlFor="mp-p">Phone</label><input id="mp-p" name="phone" type="tel" defaultValue={staff.phone ?? ''} autoComplete="tel" /></div>
              <div><label htmlFor="mp-a">Address</label><input id="mp-a" name="address" type="text" defaultValue={staff.address ?? ''} autoComplete="street-address" /></div>
            </div>
            <p style={{ margin: '12px 0 0' }}><button className="btn">Save my details</button></p>
          </form>
          <form action={changeMyPassword} className="card">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="page" value={page} />
            <b>Portal password</b>
            <div className="row">
              <div><label htmlFor="mp-n">New password (8 characters or more)</label><input id="mp-n" name="password" type="password" minLength={8} autoComplete="new-password" required /></div>
              <div><label htmlFor="mp-n2">Type it again</label><input id="mp-n2" name="again" type="password" minLength={8} autoComplete="new-password" required /></div>
            </div>
            <p style={{ margin: '12px 0 0' }}><button className="btn g">Change my password</button></p>
          </form>
          <div className="card">
            <b>Set by the school</b>
            <p className="hint" style={{ margin: '2px 0 8px' }}>You cannot change these. Contact the school admin.</p>
            {fixed('Sign-in email', email ?? staff.email)}
            {fixed('Position', staff.position)}
            {fixed('Section', SECTION[staff.section] ?? staff.section)}
            {fixed('Salary', pay?.salary ? `${naira(pay.salary)} / ${PERIOD[pay.pay_period] ?? pay.pay_period}` : null)}
            {fixed('TAX ID', pay?.tax_id)}
            {fixed('Salary account', pay?.bank_name && pay.account_number ? `${pay.bank_name} · ${pay.account_number} · ${pay.account_name ?? ''}` : null)}
          </div>
        </>
      )
    }
    const { data: me } = await supabase.from('students').select('id, admission_no, surname, first_name, other_name, classroom_id, parent_id, phone, email, address, photo_path').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
    if (!me) return (<>{top}<div className="card">Your sign-in is not linked to a staff member or a student in this school, so there is no profile to show here.</div></>)
    const [{ data: room }, { data: parent }] = await Promise.all([
      supabase.from('classrooms').select('name').eq('id', me.classroom_id).maybeSingle(),
      supabase.from('parents').select('name, phone').eq('id', me.parent_id).maybeSingle(),
    ])
    const name = [me.first_name, me.other_name, me.surname].filter(Boolean).join(' ')
    return (
      <>
        {top}
        <form action={saveMyStudentProfile} className="card">
          <input type="hidden" name="slug" value={slug} />
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <Photo url={await photoUrl(me.photo_path)} name={name} />
            <div style={{ flex: 1, minWidth: 200 }}><label htmlFor="ms-ph">Passport photo</label><input id="ms-ph" name="photo" type="file" accept="image/jpeg,image/png,image/webp" /><p className="hint" style={{ margin: '4px 0 0' }}>JPG, PNG or WebP, up to 2 MB.</p></div>
          </div>
          <div className="row">
            <div><label htmlFor="ms-p">Phone (optional)</label><input id="ms-p" name="phone" type="tel" defaultValue={me.phone ?? ''} autoComplete="tel" /></div>
            <div><label htmlFor="ms-e">Email (optional)</label><input id="ms-e" name="email" type="email" defaultValue={me.email ?? ''} autoComplete="email" /></div>
          </div>
          <label htmlFor="ms-a">Address</label>
          <input id="ms-a" name="address" type="text" defaultValue={me.address ?? ''} autoComplete="street-address" />
          <p style={{ margin: '12px 0 0' }}><button className="btn">Save my details</button></p>
        </form>
        <div className="card">
          <b>Set by the school</b>
          {fixed('Name', name)}
          {fixed('Admission number', me.admission_no)}
          {fixed('Class', room?.name)}
          {fixed('Parent / guardian', parent ? `${parent.name}${parent.phone ? ` · ${parent.phone}` : ''}` : null)}
        </div>
      </>
    )
  }
}
