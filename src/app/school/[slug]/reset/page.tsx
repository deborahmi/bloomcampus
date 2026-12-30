import { getSchool } from '@/lib/school'
import { resetPassword } from '../school-life'
import { Notice } from '../notice'
import { PasswordBox } from './password-box'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function ResetPassword({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin, userId } = await getSchool(slug)
  if (!canAdmin) return (<><h2>Reset Password</h2><div className="card">Only the school admin (proprietor) can reset passwords. Ask them to reset yours.</div></>)
  const { data: staff } = await supabase.from('staff').select('id, user_id, title, first_name, surname, position').eq('school_id', school.id).not('user_id', 'is', null).order('surname')
  return (
    <>
      <h2>Reset Password</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Only the school admin (proprietor) can reset passwords. Choose the person, set a new password, then give it to them. A student’s password is set on that student’s own page, under People, then Students.</div>
      <form action={resetPassword} className="card">
        <input type="hidden" name="slug" value={slug} />
        <label htmlFor="rp-who">Whose password?</label>
        <select id="rp-who" name="staff_id" required>
          {(staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.title ? `${s.title}. ` : ''}{s.first_name} {s.surname} — {s.position}{s.user_id === userId ? ' (you)' : ''}</option>)}
        </select>
        <label htmlFor="rp-new">New password (8 characters or more)</label>
        <PasswordBox />
        <p style={{ margin: '12px 0 0' }}><button className="btn" disabled={!staff?.length}>Reset password</button></p>
        {!staff?.length ? <p className="hint" style={{ margin: '8px 0 0' }}>No staff member has a sign-in yet.</p> : null}
      </form>
    </>
  )
}
