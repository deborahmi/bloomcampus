'use server'

import { MGMT, notify } from '@/lib/notify'
import { createAdminClient } from '@/lib/supabase/admin'
import { admissionOpen, positionsOf } from '@/lib/admissions'

export type ApplyState = { ok?: string; error?: string }
const t = (fd: FormData, k: string, max: number) => String(fd.get(k) ?? '').trim().slice(0, max)

// A visitor applies from a school's public page. Visitors cannot write to the database, so the server
// checks that this school is taking this kind of application today, then saves the form itself.
export async function apply(_prev: ApplyState, fd: FormData): Promise<ApplyState> {
  // A box people cannot see. Only automatic form-fillers complete it, so a filled one is quietly dropped.
  if (String(fd.get('website') ?? '')) return { ok: 'Thank you. Your application has been sent to the school.' }
  const kind = fd.get('kind') === 'staff' ? 'staff' : 'student'
  const name = t(fd, 'name', 120)
  const phone = t(fd, 'phone', 30)
  const email = t(fd, 'email', 120)
  const wanted = t(fd, 'wanted', 80)
  const birth = t(fd, 'date_of_birth', 10)
  if (!name) return { error: kind === 'student' ? 'Enter the child’s full name.' : 'Enter your full name.' }
  if (!wanted) return { error: kind === 'student' ? 'Choose the class you are applying for.' : 'Choose the position you are applying for.' }
  if (phone.replace(/\D/g, '').length < 7) return { error: 'Enter a phone number the school can call.' }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'That email address does not look right.' }
  if (kind === 'student' && !t(fd, 'guardian_name', 120)) return { error: 'Enter the parent or guardian’s name.' }
  if (birth && !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return { error: 'Enter the date of birth as a date.' }
  let admin
  try { admin = createAdminClient() } catch { return { error: 'Applications cannot be taken right now. Please contact the school directly.' } }
  const { data: school } = await admin.from('schools').select('id, status, profile').eq('slug', t(fd, 'slug', 80)).maybeSingle()
  if (!school || school.status !== 'active') return { error: 'This school is not available.' }
  const open = admissionOpen(school.profile, new Date().toISOString().slice(0, 10))
  if (kind === 'student' ? !open.student : !open.staff) return { error: open.deadlinePassed && kind === 'student' ? 'The application deadline has passed.' : 'This school is not taking these applications at the moment.' }
  if (kind === 'staff' && positionsOf(school.profile).length && !positionsOf(school.profile).includes(wanted)) return { error: 'Choose one of the listed positions.' }
  // A ceiling on how many can arrive in a day, so nobody can flood a school's list.
  const since = new Date(Date.now() - 86400000).toISOString()
  const { count } = await admin.from('applications').select('id', { count: 'exact', head: true }).eq('school_id', school.id).gte('created_at', since)
  if ((count ?? 0) >= 300) return { error: 'The school has received a very large number of applications today. Please try again tomorrow or contact the school directly.' }
  const { error } = await admin.from('applications').insert({
    school_id: school.id, kind, name, wanted, phone, email: email || null, note: t(fd, 'note', 600) || null,
    gender: ['Male', 'Female'].includes(t(fd, 'gender', 10)) ? t(fd, 'gender', 10) : null, date_of_birth: birth || null, guardian_name: kind === 'student' ? t(fd, 'guardian_name', 120) : null,
  })
  if (!error) await notify({ school: school.id, roles: MGMT, title: kind === 'student' ? 'New admission application' : 'New staff application', body: `${name} · ${wanted}`, go: 'adm' })
  return error ? { error: 'Your application could not be sent. Please try again.' } : { ok: 'Thank you. Your application has been sent to the school. They will contact you on the phone number you gave.' }
}
