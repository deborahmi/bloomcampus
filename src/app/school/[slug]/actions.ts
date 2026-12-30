'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const orNull = (v: string) => v || null

function back(slug: string, page: string, error?: string): never {
  redirect(`/school/${slug}/${page}${error ? `?error=${encodeURIComponent(error)}` : ''}`)
}
function why(e: { code?: string } | null, duplicate = 'That already exists.') {
  if (!e) return undefined
  if (e.code === '23505') return duplicate
  if (e.code === '23503') return 'This is still in use, so it cannot be deleted.'
  if (e.code === '42501') return 'You do not have permission to do that.'
  return 'That could not be saved. Please check the details and try again.'
}

// ---------- terms ----------
export async function addTerm(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const year = Number(t(fd, 'session_year'))
  const termNo = Number(t(fd, 'term_no'))
  const starts = t(fd, 'starts_on')
  const ends = t(fd, 'ends_on')
  if (!year || !termNo || !starts || !ends) back(slug, 'terms', 'Fill in the session, the term and both dates.')
  if (ends <= starts) back(slug, 'terms', 'The term must end after it starts.')
  const current = fd.get('is_current') === 'on'
  if (current) await supabase.from('terms').update({ is_current: false }).eq('school_id', school.id).eq('is_current', true)
  const { error } = await supabase.from('terms').insert({
    school_id: school.id, session_year: year, term_no: termNo, starts_on: starts, ends_on: ends,
    next_term_begins: orNull(t(fd, 'next_term_begins')), is_current: current,
  })
  back(slug, 'terms', why(error, 'That term already exists for this session.'))
}

export async function setCurrentTerm(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  await supabase.from('terms').update({ is_current: false }).eq('school_id', school.id).eq('is_current', true)
  const { error } = await supabase.from('terms').update({ is_current: true }).eq('school_id', school.id).eq('id', t(fd, 'id'))
  back(slug, 'terms', why(error))
}

export async function deleteTerm(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  // A term that already has scores, bills or report cards is kept: deleting it would erase them.
  for (const table of ['scores', 'bills', 'report_cards'] as const) {
    const { count } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('term_id', id)
    if (count) back(slug, 'terms', 'This term already has scores, bills or report cards, so it cannot be deleted.')
  }
  const { error } = await supabase.from('terms').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'terms', why(error))
}

// ---------- classes ----------
export async function addClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name')
  const level = t(fd, 'level')
  if (!name || !school.levels.includes(level)) back(slug, 'classes', 'Enter the class name and choose its level.')
  const { error } = await supabase.from('classrooms').insert({
    school_id: school.id, name, level, stream: orNull(t(fd, 'stream')),
    sort_order: Number(t(fd, 'sort_order')) || 0, class_teacher_id: orNull(t(fd, 'class_teacher_id')),
  })
  back(slug, 'classes', why(error, 'A class with that name already exists.'))
}

export async function updateClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { error } = await supabase
    .from('classrooms')
    .update({ class_teacher_id: orNull(t(fd, 'class_teacher_id')), second_teacher_id: orNull(t(fd, 'second_teacher_id')) })
    .eq('school_id', school.id)
    .eq('id', id)
  back(slug, `classes/${id}`, why(error))
}

export async function deleteClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { count } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('classroom_id', id)
  if (count) back(slug, 'classes', 'This class still has students. Move them to another class first.')
  const { error } = await supabase.from('classrooms').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'classes', why(error))
}

export async function addClassSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const classroomId = t(fd, 'classroom_id')
  const subjectIds = fd.getAll('subject_id').map(String).filter(Boolean)
  if (!subjectIds.length) back(slug, `classes/${classroomId}`, 'Tick at least one subject.')
  const { error } = await supabase.from('class_subjects').insert(
    subjectIds.map((subject_id) => ({ school_id: school.id, classroom_id: classroomId, subject_id, teacher_id: orNull(t(fd, 'teacher_id')) }))
  )
  back(slug, `classes/${classroomId}`, why(error, 'One of those subjects is already in this class.'))
}

export async function setSubjectTeacher(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error } = await supabase
    .from('class_subjects')
    .update({ teacher_id: orNull(t(fd, 'teacher_id')) })
    .eq('school_id', school.id)
    .eq('id', t(fd, 'id'))
  back(slug, `classes/${t(fd, 'classroom_id')}`, why(error))
}

export async function removeClassSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const page = `classes/${t(fd, 'classroom_id')}`
  const { count } = await supabase.from('scores').select('id', { count: 'exact', head: true }).eq('class_subject_id', id)
  if (count) back(slug, page, 'Scores have been entered for this subject in this class, so it cannot be removed.')
  const { error } = await supabase.from('class_subjects').delete().eq('school_id', school.id).eq('id', id)
  back(slug, page, why(error))
}

// ---------- subjects ----------
export async function addSubjects(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const names = [...new Set(t(fd, 'names').split(/[\n,]+/).map((n) => n.trim()).filter(Boolean))]
  if (!names.length) back(slug, 'subjects', 'Type at least one subject.')
  const { error } = await supabase.from('subjects').insert(names.map((name) => ({ school_id: school.id, name })))
  back(slug, 'subjects', why(error, 'One of those subjects already exists. Nothing was added.'))
}

export async function setSubjectStatus(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const status = t(fd, 'status') === 'inactive' ? 'inactive' : 'active'
  const { error } = await supabase.from('subjects').update({ status }).eq('school_id', school.id).eq('id', t(fd, 'id'))
  back(slug, 'subjects', why(error))
}

export async function deleteSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { count } = await supabase.from('class_subjects').select('id', { count: 'exact', head: true }).eq('subject_id', id)
  if (count) back(slug, 'subjects', 'This subject is taught in a class. Remove it from the class first, or switch it off instead.')
  const { error } = await supabase.from('subjects').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'subjects', why(error))
}

// ---------- staff ----------
const STAFF_ROLES = ['principal', 'vice_principal', 'head_teacher', 'accountant', 'teacher', 'house_staff']

export async function addStaff(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, 'staff', 'Only the school admin can add staff.')
  const surname = t(fd, 'surname')
  const firstName = t(fd, 'first_name')
  const email = t(fd, 'email').toLowerCase()
  const password = String(fd.get('password') ?? '')
  const roles = fd.getAll('roles').map(String).filter((r) => STAFF_ROLES.includes(r))
  const section = ['all', 'nursery_primary', 'secondary'].includes(t(fd, 'section')) ? t(fd, 'section') : 'all'
  if (!surname || !firstName) back(slug, 'staff', 'Enter the surname and first name.')
  if (roles.length && (!email || password.length < 8)) {
    back(slug, 'staff', 'To give someone a role they need a sign-in: enter their email and a starting password of 8 characters or more.')
  }
  if (password && password.length < 8) back(slug, 'staff', 'The starting password must be at least 8 characters.')
  if (roles.includes('principal')) {
    const { count } = await supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('school_id', school.id).eq('role', 'principal').eq('status', 'active')
    if (count) back(slug, 'staff', 'This school already has a principal. A school has one principal and any number of vice principals.')
  }

  let userId: string | null = null
  let admin: ReturnType<typeof createAdminClient> | null = null
  if (email && password) {
    try {
      admin = createAdminClient()
    } catch {
      back(slug, 'staff', 'Sign-ins cannot be created yet: the server is missing its secret key.')
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error || !data.user) {
      back(slug, 'staff', /already/i.test(error?.message ?? '') ? 'An account with that email already exists.' : 'The sign-in could not be created. Please try again.')
    }
    userId = data.user.id
  }

  const { data: staff, error } = await supabase
    .from('staff')
    .insert({
      school_id: school.id, user_id: userId, title: orNull(t(fd, 'title')), surname, first_name: firstName,
      phone: orNull(t(fd, 'phone')), email: orNull(email), address: orNull(t(fd, 'address')),
      position: t(fd, 'position') || 'Teacher', section,
    })
    .select('id')
    .single()
  let failed = error
  if (!failed && staff && userId && roles.length) {
    const res = await supabase.from('memberships').insert(roles.map((role) => ({ school_id: school.id, user_id: userId, role, section })))
    failed = res.error
  }
  const salary = Number(t(fd, 'salary'))
  if (!failed && staff && salary > 0) {
    const res = await supabase.from('staff_pay').insert({
      staff_id: staff.id, school_id: school.id, salary, pay_period: ['week', 'month', 'year'].includes(t(fd, 'pay_period')) ? t(fd, 'pay_period') : 'month',
      tax_id: orNull(t(fd, 'tax_id')), bank_details: orNull(t(fd, 'bank_details')),
    })
    failed = res.error
  }
  if (failed) {
    // Undo everything so no half-made staff record or unused sign-in is left behind.
    if (staff) await supabase.from('staff').delete().eq('id', staff.id)
    if (userId && admin) await admin.auth.admin.deleteUser(userId)
    back(slug, 'staff', why(failed))
  }
  back(slug, 'staff')
}

export async function setStaffStatus(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const status = t(fd, 'status') === 'inactive' ? 'inactive' : 'active'
  const { data: row, error } = await supabase.from('staff').update({ status }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('user_id').maybeSingle()
  // Switching a person off also switches off their roles, so they can no longer open the school.
  if (!error && row?.user_id) await supabase.from('memberships').update({ status }).eq('school_id', school.id).eq('user_id', row.user_id).neq('role', 'admin')
  back(slug, 'staff', why(error))
}
