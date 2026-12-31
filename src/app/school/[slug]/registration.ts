'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { classScope, inScope } from '@/lib/class-teacher'
import { settle, tickedFrom, type Group, type Offer } from '@/lib/registration'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const here = (fd: FormData) => `reg?${new URLSearchParams({ ...(t(fd, 'class') ? { class: t(fd, 'class') } : {}), ...(t(fd, 'student') ? { student: t(fd, 'student') } : {}) })}`
const mgmtOnly = 'Only the school’s management can change subject groups and limits.'

// ---------- set-up: groups, elective subjects, which classes register ----------
export async function saveGroup(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, here(fd), mgmtOnly)
  const name = t(fd, 'name')
  if (!name) back(slug, here(fd), 'Give the group a name.')
  const { count } = await supabase.from('subject_groups').select('id', { count: 'exact', head: true }).eq('school_id', school.id)
  const { data, error } = await supabase.from('subject_groups').insert({ school_id: school.id, name, pick_one: fd.get('pick_one') === 'on', sort_order: count ?? 0 }).select('id').maybeSingle()
  if (error?.code === '23505') back(slug, here(fd), `You already have a group called “${name}”.`)
  if (error || !data) back(slug, here(fd), mgmtOnly)
  const subjects = fd.getAll('subject').map(String)
  if (subjects.length) await supabase.from('subjects').update({ group_id: data.id }).eq('school_id', school.id).in('id', subjects)
  back(slug, here(fd), undefined, `Group “${name}” created with ${subjects.length} subject${subjects.length === 1 ? '' : 's'}.`)
}

export async function deleteGroup(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data, error } = await supabase.from('subject_groups').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, here(fd), error || !data?.length ? mgmtOnly : undefined, 'Group removed. Its subjects are now in no group.')
}

export async function saveSubjectTypes(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, here(fd), mgmtOnly)
  const { data: subjects } = await supabase.from('subjects').select('id, group_id, elective').eq('school_id', school.id)
  for (const s of subjects ?? []) {
    if (!fd.has(`g:${s.id}`)) continue
    const group_id = t(fd, `g:${s.id}`) || null
    const elective = fd.get(`e:${s.id}`) === 'on'
    if (group_id === s.group_id && elective === s.elective) continue
    const { error } = await supabase.from('subjects').update({ group_id, elective }).eq('school_id', school.id).eq('id', s.id)
    if (error) back(slug, here(fd), mgmtOnly)
  }
  back(slug, here(fd), undefined, 'Subject groups and types saved.')
}

export async function saveLimits(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, here(fd), mgmtOnly)
  const { data: rooms } = await supabase.from('classrooms').select('id, subject_choice, min_subjects').eq('school_id', school.id)
  for (const r of rooms ?? []) {
    if (!fd.has(`m:${r.id}`)) continue
    const subject_choice = fd.get(`c:${r.id}`) === 'on'
    const n = Math.floor(Number(t(fd, `m:${r.id}`)))
    const min_subjects = n >= 1 && n <= 40 ? n : null
    if (subject_choice === r.subject_choice && min_subjects === r.min_subjects) continue
    const { error } = await supabase.from('classrooms').update({ subject_choice, min_subjects }).eq('school_id', school.id).eq('id', r.id)
    if (error) back(slug, here(fd), mgmtOnly)
  }
  back(slug, 'reg', undefined, 'Saved which classes register subjects, and their minimums.')
}

// ---------- the class's subjects and groups, as both forms need them ----------
async function classChoices(supabase: Awaited<ReturnType<typeof getSchool>>['supabase'], schoolId: string, classroomId: string) {
  const [{ data: room }, { data: taught }, { data: subjects }, { data: groups }] = await Promise.all([
    supabase.from('classrooms').select('id, name, subject_choice, min_subjects').eq('school_id', schoolId).eq('id', classroomId).maybeSingle(),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', schoolId).eq('classroom_id', classroomId),
    supabase.from('subjects').select('id, name, elective, group_id, status').eq('school_id', schoolId),
    supabase.from('subject_groups').select('id, name, pick_one, sort_order').eq('school_id', schoolId),
  ])
  const of = new Map((subjects ?? []).map((s) => [s.id, s]))
  const offers: Offer[] = (taught ?? []).filter((x) => of.get(x.subject_id)?.status === 'active').map((x) => ({ id: x.id, subject_id: x.subject_id, name: of.get(x.subject_id)!.name, elective: of.get(x.subject_id)!.elective, group_id: of.get(x.subject_id)!.group_id }))
  return { room, offers, groups: (groups ?? []) as Group[] }
}

// ---------- staff: correct a student's combination and verify it ----------
export async function verifyRegistration(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = here(fd)
  const { supabase, school, userId } = await getSchool(slug)
  const { data: student } = await supabase.from('students').select('id, classroom_id, first_name, surname').eq('school_id', school.id).eq('id', t(fd, 'student')).maybeSingle()
  if (!student) back(slug, 'reg', 'That student was not found.')
  if (!inScope(await classScope(slug), student.classroom_id)) back(slug, 'reg', 'Only the class teacher of this class, or the school’s management, can verify its registrations.')
  const { room, offers, groups } = await classChoices(supabase, school.id, student.classroom_id)
  if (!room?.subject_choice) back(slug, 'reg', 'This class does not register subjects.')
  const { chosen, error: problem } = settle(offers, groups, tickedFrom(fd), room.min_subjects)
  if (problem) back(slug, page, problem)
  const ids = offers.map((o) => o.id)
  const wiped = await supabase.from('student_subjects').delete().eq('school_id', school.id).eq('student_id', student.id).in('class_subject_id', ids)
  const put = wiped.error ? wiped : await supabase.from('student_subjects').insert(chosen.map((class_subject_id) => ({ student_id: student.id, class_subject_id, school_id: school.id })))
  if (put.error) back(slug, page, 'The subjects could not be saved.')
  const { error } = await supabase.from('subject_registrations').upsert({ student_id: student.id, classroom_id: student.classroom_id, school_id: school.id, status: 'verified', verified_by: userId, verified_at: new Date().toISOString() })
  back(slug, page, error ? 'The subjects were saved, but the registration could not be marked as verified.' : undefined, `${student.first_name} ${student.surname}: ${chosen.length} subjects saved and verified.`)
}

export async function resetRegistration(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = here(fd)
  const { supabase, school } = await getSchool(slug)
  const { data: student } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('id', t(fd, 'student')).maybeSingle()
  if (!student || !inScope(await classScope(slug), student.classroom_id)) back(slug, 'reg', 'Only the class teacher of this class, or the school’s management, can reset a registration.')
  const { data: taught } = await supabase.from('class_subjects').select('id').eq('school_id', school.id).eq('classroom_id', student.classroom_id)
  await supabase.from('student_subjects').delete().eq('school_id', school.id).eq('student_id', student.id).in('class_subject_id', (taught ?? []).map((x) => x.id))
  const { error } = await supabase.from('subject_registrations').delete().eq('school_id', school.id).eq('student_id', student.id).eq('classroom_id', student.classroom_id)
  back(slug, page, error ? 'The registration could not be reset.' : undefined, 'Registration reset. The student can register again.')
}

// ---------- student: choose and submit ----------
export async function submitRegistration(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) back(slug, 'sreg', 'Only a student’s own sign-in can register subjects.')
  const { room, offers, groups } = await classChoices(supabase, school.id, me.classroom_id)
  if (!room?.subject_choice) back(slug, 'sreg', 'Your class does not register subjects.')
  const { data: reg } = await supabase.from('subject_registrations').select('status').eq('student_id', me.id).eq('classroom_id', me.classroom_id).maybeSingle()
  if (reg?.status === 'verified') back(slug, 'sreg', 'Your subjects have already been verified. Ask your class teacher if something needs changing.')
  const { chosen, error: problem } = settle(offers, groups, tickedFrom(fd), room.min_subjects)
  if (problem) back(slug, 'sreg', problem)
  // Students cannot write these tables themselves. The server has checked the combination, so it saves it for them.
  let admin
  try { admin = createAdminClient() } catch { back(slug, 'sreg', 'Registration cannot be saved yet: the server is missing its secret key.') }
  const ids = offers.map((o) => o.id)
  const wiped = await admin.from('student_subjects').delete().eq('school_id', school.id).eq('student_id', me.id).in('class_subject_id', ids)
  const put = wiped.error ? wiped : await admin.from('student_subjects').insert(chosen.map((class_subject_id) => ({ student_id: me.id, class_subject_id, school_id: school.id })))
  if (put.error) back(slug, 'sreg', 'Your subjects could not be saved. Please try again.')
  const { error } = await admin.from('subject_registrations').upsert({ student_id: me.id, classroom_id: me.classroom_id, school_id: school.id, status: 'submitted', submitted_at: new Date().toISOString(), verified_by: null, verified_at: null })
  back(slug, 'sreg', error ? 'Your subjects could not be submitted. Please try again.' : undefined, `${chosen.length} subjects submitted. Your class teacher will verify them.`)
}
