'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { savePhoto } from '@/lib/photos'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  redirect(`/school/${slug}/${page}${error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''}`)
}
const pageOf = (fd: FormData) => (['mypf', 'myp', 'mya', 'mys'].includes(t(fd, 'page')) ? t(fd, 'page') : 'mypf')
const photoOf = (fd: FormData) => { const f = fd.get('photo'); return f instanceof File && f.size > 0 ? f : null }

// People change their own details here. They cannot normally write the staff or student lists, so the
// server does it for them, and only for their own record and only for the boxes on this page.
export async function saveMyStaffProfile(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = pageOf(fd)
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) back(slug, page, 'Your sign-in is not linked to a staff record in this school.')
  const surname = t(fd, 'surname')
  const first_name = t(fd, 'first_name')
  if (!surname || !first_name) back(slug, page, 'Enter your surname and first name.')
  let admin
  try { admin = createAdminClient() } catch { back(slug, page, 'Your details cannot be saved yet: the server is missing its secret key.') }
  const row: Record<string, string | null> = { title: t(fd, 'title') || null, surname, first_name, phone: t(fd, 'phone') || null, address: t(fd, 'address') || null }
  const photo = photoOf(fd)
  if (photo) {
    const saved = await savePhoto(photo, `${school.id}/staff`, me.id)
    if (saved.error) back(slug, page, saved.error)
    row.photo_path = saved.path!
  }
  const { error } = await admin.from('staff').update(row).eq('school_id', school.id).eq('id', me.id)
  back(slug, page, error ? 'Your details could not be saved.' : undefined, 'Your details are saved.')
}

export async function saveMyStudentProfile(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) back(slug, 'mys', 'Your sign-in is not linked to a student in this school.')
  const email = t(fd, 'email')
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) back(slug, 'mys', 'That email address does not look right.')
  let admin
  try { admin = createAdminClient() } catch { back(slug, 'mys', 'Your details cannot be saved yet: the server is missing its secret key.') }
  const row: Record<string, string | null> = { phone: t(fd, 'phone') || null, email: email || null, address: t(fd, 'address') || null }
  const photo = photoOf(fd)
  if (photo) {
    const saved = await savePhoto(photo, `${school.id}/students`, me.id)
    if (saved.error) back(slug, 'mys', saved.error)
    row.photo_path = saved.path!
  }
  const { error } = await admin.from('students').update(row).eq('school_id', school.id).eq('id', me.id)
  back(slug, 'mys', error ? 'Your details could not be saved.' : undefined, 'Your details are saved.')
}

// A staff member changes their own portal password. (A student's is set by the school.)
export async function changeMyPassword(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = pageOf(fd)
  const { supabase, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) back(slug, 'mys', 'A student’s password is set by the school. Ask your class teacher or the school admin.')
  const password = String(fd.get('password') ?? '')
  if (password.length < 8) back(slug, page, 'The new password must be 8 characters or more.')
  if (password !== String(fd.get('again') ?? '')) back(slug, page, 'The two passwords are not the same.')
  const { error } = await supabase.auth.updateUser({ password })
  back(slug, page, error ? 'The password could not be changed. Try a longer or less common one.' : undefined, 'Your password is changed. Use the new one next time you sign in.')
}
