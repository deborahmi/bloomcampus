'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { studentLoginEmail } from '@/lib/students'
import { readBank } from '@/lib/bank'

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
  if (!name || !school.levels.includes(level)) back(slug, 'rooms', 'Enter the class name and choose its level.')
  if (t(fd, 'second_teacher_id') && t(fd, 'second_teacher_id') === t(fd, 'class_teacher_id')) back(slug, 'rooms', 'The 2nd class teacher must be a different person from the class teacher.')
  // Only secondary classes have a stream, and it becomes part of the name: "SSS 1" + "Science" is "SSS 1 Science".
  // That is what lets SSS 1 Science, SSS 1 Art and SSS 1 Commercial sit side by side.
  const stream = level === 'secondary' ? t(fd, 'stream') : ''
  const full = stream && !name.toLowerCase().includes(stream.toLowerCase()) ? `${name} ${stream}` : name
  const { error } = await supabase.from('classrooms').insert({
    school_id: school.id, name: full, level, stream: orNull(stream),
    sort_order: Number(t(fd, 'sort_order')) || 0, class_teacher_id: orNull(t(fd, 'class_teacher_id')), second_teacher_id: orNull(t(fd, 'second_teacher_id')),
  })
  back(slug, 'rooms', why(error, `A class called “${full}” already exists.${stream ? '' : level === 'secondary' ? ' To add another stream of the same class, fill in the Stream box (Art, Commercial…).' : ''}`))
}

export async function updateClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  if (t(fd, 'second_teacher_id') && t(fd, 'second_teacher_id') === t(fd, 'class_teacher_id')) back(slug, `rooms/${id}`, 'The 2nd class teacher must be a different person from the class teacher.')
  const { error } = await supabase
    .from('classrooms')
    .update({ class_teacher_id: orNull(t(fd, 'class_teacher_id')), second_teacher_id: orNull(t(fd, 'second_teacher_id')) })
    .eq('school_id', school.id)
    .eq('id', id)
  back(slug, `rooms/${id}`, why(error))
}

export async function deleteClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { count } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('classroom_id', id)
  if (count) back(slug, 'rooms', 'This class still has students. Move them to another class first.')
  const { error } = await supabase.from('classrooms').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'rooms', why(error))
}

export async function addClassSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const classroomId = t(fd, 'classroom_id')
  const subjectIds = fd.getAll('subject_id').map(String).filter(Boolean)
  if (!subjectIds.length) back(slug, `rooms/${classroomId}`, 'Tick at least one subject.')
  const { error } = await supabase.from('class_subjects').insert(
    subjectIds.map((subject_id) => ({ school_id: school.id, classroom_id: classroomId, subject_id, teacher_id: orNull(t(fd, 'teacher_id')) }))
  )
  back(slug, `rooms/${classroomId}`, why(error, 'One of those subjects is already in this class.'))
}

export async function setSubjectTeacher(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error } = await supabase
    .from('class_subjects')
    .update({ teacher_id: orNull(t(fd, 'teacher_id')) })
    .eq('school_id', school.id)
    .eq('id', t(fd, 'id'))
  back(slug, `rooms/${t(fd, 'classroom_id')}`, why(error))
}

export async function removeClassSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const page = `rooms/${t(fd, 'classroom_id')}`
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
  if (!names.length) back(slug, 'subj', 'Type at least one subject.')
  const { error } = await supabase.from('subjects').insert(names.map((name) => ({ school_id: school.id, name })))
  back(slug, 'subj', why(error, 'One of those subjects already exists. Nothing was added.'))
}

export async function setSubjectStatus(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const status = t(fd, 'status') === 'inactive' ? 'inactive' : 'active'
  const { error } = await supabase.from('subjects').update({ status }).eq('school_id', school.id).eq('id', t(fd, 'id'))
  back(slug, 'subj', why(error))
}

export async function deleteSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { count } = await supabase.from('class_subjects').select('id', { count: 'exact', head: true }).eq('subject_id', id)
  if (count) back(slug, 'subj', 'This subject is taught in a class. Remove it from the class first, or switch it off instead.')
  const { error } = await supabase.from('subjects').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'subj', why(error))
}

// ---------- staff ----------
const STAFF_ROLES = ['principal', 'vice_principal', 'head_teacher', 'accountant', 'teacher', 'house_staff']

export async function addStaff(fd: FormData) {
  const slug = t(fd, 'slug')
  const kind = ['teacher', 'accountant', 'admin'].includes(t(fd, 'kind')) ? t(fd, 'kind') : 'teacher'
  const page = { teacher: 'teach', accountant: 'acct', admin: 'admins' }[kind]!
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, page, 'Only the school admin can add staff.')
  const surname = t(fd, 'surname')
  const firstName = t(fd, 'first_name')
  const email = t(fd, 'email').toLowerCase()
  const password = String(fd.get('password') ?? '')
  const roles = fd.getAll('roles').map(String).filter((r) => STAFF_ROLES.includes(r))
  const section = ['all', 'nursery_primary', 'secondary'].includes(t(fd, 'section')) ? t(fd, 'section') : 'all'
  if (!surname || !firstName) back(slug, page, 'Enter the surname and first name.')
  if (roles.length && (!email || password.length < 8)) {
    back(slug, page, 'To give someone a role they need a sign-in: enter their email and a starting password of 8 characters or more.')
  }
  if (password && password.length < 8) back(slug, page, 'The starting password must be at least 8 characters.')
  const account = readBank((k) => t(fd, k))
  if (account.error) back(slug, page, account.error)
  if (roles.includes('principal')) {
    const { count } = await supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('school_id', school.id).eq('role', 'principal').eq('status', 'active')
    if (count) back(slug, page, 'This school already has a principal. A school has one principal and any number of vice principals.')
  }

  let userId: string | null = null
  let admin: ReturnType<typeof createAdminClient> | null = null
  if (email && password) {
    try {
      admin = createAdminClient()
    } catch {
      back(slug, page, 'Sign-ins cannot be created yet: the server is missing its secret key.')
    }
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error || !data.user) {
      back(slug, page, /already/i.test(error?.message ?? '') ? 'An account with that email already exists.' : 'The sign-in could not be created. Please try again.')
    }
    userId = data.user.id
  }

  const { data: staff, error } = await supabase
    .from('staff')
    .insert({
      school_id: school.id, user_id: userId, title: orNull(t(fd, 'title')), surname, first_name: firstName,
      phone: orNull(t(fd, 'phone')), email: orNull(email), address: orNull(t(fd, 'address')),
      position: t(fd, 'position') || 'Teacher', section, kind,
    })
    .select('id')
    .single()
  // Added from an accepted application: the application is marked so it is not added twice.
  if (!error && staff && /^[0-9a-f-]{36}$/.test(t(fd, 'application'))) await supabase.from('applications').update({ enrolled_staff_id: staff.id }).eq('school_id', school.id).eq('id', t(fd, 'application'))
  let failed = error
  if (!failed && staff && userId && roles.length) {
    const res = await supabase.from('memberships').insert(roles.map((role) => ({ school_id: school.id, user_id: userId, role, section })))
    failed = res.error
  }
  const salary = Number(t(fd, 'salary')) || 0
  if (!failed && staff && (salary > 0 || account.bank)) {
    const res = await supabase.from('staff_pay').insert({
      staff_id: staff.id, school_id: school.id, salary, pay_period: ['week', 'month', 'year'].includes(t(fd, 'pay_period')) ? t(fd, 'pay_period') : 'month',
      tax_id: orNull(t(fd, 'tax_id')), ...(account.bank ?? {}),
    })
    failed = res.error
  }
  if (failed) {
    // Undo everything so no half-made staff record or unused sign-in is left behind.
    if (staff) await supabase.from('staff').delete().eq('id', staff.id)
    if (userId && admin) await admin.auth.admin.deleteUser(userId)
    back(slug, page, why(failed))
  }
  back(slug, page)
}

export async function setStaffStatus(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const status = t(fd, 'status') === 'inactive' ? 'inactive' : 'active'
  const { data: row, error } = await supabase.from('staff').update({ status }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('user_id').maybeSingle()
  // Switching a person off also switches off their roles, so they can no longer open the school.
  if (!error && row?.user_id) await supabase.from('memberships').update({ status }).eq('school_id', school.id).eq('user_id', row.user_id).neq('role', 'admin')
  back(slug, ['teach', 'acct', 'admins'].includes(t(fd, 'page')) ? t(fd, 'page') : 'teach', why(error))
}

// ---------- school profile (what the public portfolio shows) ----------
export async function saveProfile(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name')
  if (!name) back(slug, 'profile', 'Enter the school name.')
  const colour = (k: string, d: string) => (/^#[0-9a-f]{6}$/i.test(t(fd, k)) ? t(fd, k) : d)
  const profile = {
    tag: t(fd, 'tag'), c1: colour('c1', '#7a1f3d'), c2: colour('c2', '#f0b429'), mis: t(fd, 'mis'), vis: t(fd, 'vis'), val: t(fd, 'val'),
    loc: t(fd, 'loc'), city: t(fd, 'city'), state: t(fd, 'state'), country: t(fd, 'country'), phone: t(fd, 'phone'), email: t(fd, 'email'), boardTxt: t(fd, 'boardTxt'),
    admS: fd.get('admS') === 'on', admF: fd.get('admF') === 'on', d1: t(fd, 'd1'), d2: t(fd, 'd2'), ex: t(fd, 'ex'), iv: t(fd, 'iv'),
  }
  const { data: old } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  // A third and fourth colour are kept only when the school says it has that many.
  const many = Math.min(4, Math.max(2, Number(t(fd, 'colours')) || 2))
  const kept = { ...((old?.profile ?? {}) as Record<string, unknown>) }
  delete kept.c3
  delete kept.c4
  const more = { ...(many >= 3 ? { c3: colour('c3', '#ffffff') } : {}), ...(many >= 4 ? { c4: colour('c4', '#111111') } : {}) }
  const mode = ['day', 'boarding', 'both'].includes(t(fd, 'boarding_mode')) ? t(fd, 'boarding_mode') : school.boarding_mode
  const { error, data } = await supabase.from('schools').update({ name, boarding_mode: mode, profile: { ...kept, ...profile, ...more } }).eq('id', school.id).select('id')
  if (!error && !data?.length) back(slug, 'profile', 'Only the school admin can change the school profile.')
  // A day school has no boarders and a boarding school no day students, so every student follows the school.
  if (!error && mode !== school.boarding_mode && mode !== 'both') await supabase.from('students').update({ residence: mode }).eq('school_id', school.id).neq('residence', mode)
  back(slug, 'profile', why(error))
}

// ---------- students and parents ----------
// A day school has only day students and a boarding school only boarders; the choice exists only where a school has both.
function studentFields(fd: FormData, mode: string) {
  return {
    admission_no: t(fd, 'admission_no'), surname: t(fd, 'surname'), first_name: t(fd, 'first_name'), other_name: orNull(t(fd, 'other_name')),
    gender: t(fd, 'gender') === 'Male' ? 'Male' : 'Female', date_of_birth: orNull(t(fd, 'date_of_birth')), classroom_id: t(fd, 'classroom_id'),
    residence: mode === 'boarding' || (mode === 'both' && t(fd, 'residence') === 'boarding') ? 'boarding' : 'day', status: t(fd, 'status') === 'inactive' ? 'inactive' : 'active', address: orNull(t(fd, 'address')),
  }
}

export async function saveStudent(fd: FormData) {
  const slug = t(fd, 'slug')
  const id = t(fd, 'id')
  const page = id ? `students/${id}` : 'students'
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, 'students', 'You do not have permission to do that.')
  const fields = studentFields(fd, school.boarding_mode)
  if (!fields.admission_no || !fields.surname || !fields.first_name) back(slug, page, 'Enter the admission number, surname and first name.')
  if (!fields.classroom_id) back(slug, page, 'Choose a class. Add classrooms first if there are none.')
  let parentId = t(fd, 'parent_id')
  let madeParent = false
  if (!parentId) {
    const name = t(fd, 'parent_name')
    if (!name) back(slug, page, 'Choose a parent or guardian, or type a new one.')
    const { data: parent, error } = await supabase.from('parents').insert({ school_id: school.id, name, phone: orNull(t(fd, 'parent_phone')) }).select('id').single()
    if (error || !parent) back(slug, page, why(error))
    parentId = parent.id
    madeParent = true
  }
  const password = String(fd.get('password') ?? '')
  if (password && password.length < 8) back(slug, page, 'The portal password must be at least 8 characters.')

  if (id) {
    const { error } = await supabase.from('students').update({ ...fields, parent_id: parentId }).eq('school_id', school.id).eq('id', id)
    if (error) back(slug, page, why(error, 'Another student already has that admission number.'))
  } else {
    const { data: made, error } = await supabase.from('students').insert({ ...fields, school_id: school.id, parent_id: parentId }).select('id').single()
    if (error || !made) {
      if (madeParent) await supabase.from('parents').delete().eq('id', parentId)
      back(slug, page, why(error, 'Another student already has that admission number.'))
    }
    // Saved from an accepted application: the application is marked so it is not added twice.
    if (/^[0-9a-f-]{36}$/.test(t(fd, 'application'))) await supabase.from('applications').update({ enrolled_student_id: made.id }).eq('school_id', school.id).eq('id', t(fd, 'application'))
    if (password) {
      const problem = await makeStudentLogin(school.id, slug, made.id, fields.admission_no, password)
      if (problem) back(slug, 'students', `The student was saved, but the portal sign-in could not be created: ${problem}`)
    }
  }
  if (id && password) {
    const problem = await makeStudentLogin(school.id, slug, id, fields.admission_no, password)
    if (problem) back(slug, page, `The details were saved, but the portal sign-in could not be set: ${problem}`)
  }
  back(slug, 'students')
}

// Creates the student's sign-in, or sets a new password if they already have one.
async function makeStudentLogin(schoolId: string, slug: string, studentId: string, admissionNo: string, password: string) {
  let admin
  try {
    admin = createAdminClient()
  } catch {
    return 'the server is missing its secret key.'
  }
  const { data: student } = await admin.from('students').select('user_id').eq('id', studentId).eq('school_id', schoolId).single()
  if (student?.user_id) {
    const { error } = await admin.auth.admin.updateUserById(student.user_id, { password })
    return error ? error.message : null
  }
  const { data, error } = await admin.auth.admin.createUser({ email: studentLoginEmail(slug, admissionNo), password, email_confirm: true })
  if (error || !data.user) return error?.message ?? 'unknown error.'
  const link = await admin.from('students').update({ user_id: data.user.id }).eq('id', studentId)
  const member = link.error ? link : await admin.from('memberships').insert({ school_id: schoolId, user_id: data.user.id, role: 'student' })
  if (member.error) {
    await admin.auth.admin.deleteUser(data.user.id)
    return 'it could not be linked to the student.'
  }
  return null
}

export async function deleteStudent(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  for (const table of ['scores', 'payments', 'report_cards'] as const) {
    const { count } = await supabase.from(table).select('id', { count: 'exact', head: true }).eq('student_id', id)
    if (count) back(slug, 'students', 'This student has scores, payments or report cards. Set them to Inactive instead of deleting.')
  }
  const { data: row } = await supabase.from('students').select('user_id').eq('school_id', school.id).eq('id', id).maybeSingle()
  const { error, data } = await supabase.from('students').delete().eq('school_id', school.id).eq('id', id).select('id')
  if (!error && data?.length && row?.user_id) {
    try { await createAdminClient().auth.admin.deleteUser(row.user_id) } catch { /* the record is gone; an unused sign-in is harmless */ }
  }
  back(slug, 'students', why(error))
}

export async function addParent(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name')
  if (!name) back(slug, 'parents', 'Enter the parent’s name.')
  const { error } = await supabase.from('parents').insert({ school_id: school.id, name, phone: orNull(t(fd, 'phone')), email: orNull(t(fd, 'email')) })
  back(slug, 'parents', why(error))
}

export async function deleteParent(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const { count } = await supabase.from('students').select('id', { count: 'exact', head: true }).eq('parent_id', id)
  if (count) back(slug, 'parents', 'This parent still has children on the list. Move the children to another parent first.')
  const { error } = await supabase.from('parents').delete().eq('school_id', school.id).eq('id', id)
  back(slug, 'parents', why(error))
}

// ---------- editing what already exists ----------
export async function updateTerm(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const starts = t(fd, 'starts_on')
  const ends = t(fd, 'ends_on')
  if (!starts || !ends) back(slug, 'terms', 'Enter both dates.')
  if (ends <= starts) back(slug, 'terms', 'The term must end after it starts.')
  const { error, data } = await supabase.from('terms').update({ starts_on: starts, ends_on: ends, next_term_begins: orNull(t(fd, 'next_term_begins')) }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'terms', error || !data?.length ? 'The term could not be changed.' : undefined)
}

export async function renameSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name')
  if (!name) back(slug, 'subj', 'Enter the subject’s name.')
  const { error, data } = await supabase.from('subjects').update({ name }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'subj', error ? why(error, 'Another subject already has that name.') : !data?.length ? 'The subject could not be changed.' : undefined)
}

const KIND_PAGE: Record<string, string> = { teacher: 'teach', accountant: 'acct', admin: 'admins' }

export async function saveStaff(fd: FormData) {
  const slug = t(fd, 'slug')
  const id = t(fd, 'id')
  const here = `staff/${id}`
  const { supabase, school, canAdmin, canFinance } = await getSchool(slug)
  const { data: person } = await supabase.from('staff').select('id, user_id, kind').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!person) back(slug, 'teach', 'That member of staff no longer exists.')
  const surname = t(fd, 'surname')
  const firstName = t(fd, 'first_name')
  if (!surname || !firstName) back(slug, here, 'Enter the surname and first name.')
  const email = t(fd, 'email').toLowerCase()
  const password = String(fd.get('password') ?? '')
  if (password && password.length < 8) back(slug, here, 'The password must be at least 8 characters.')
  const account = readBank((k) => t(fd, k))
  if (account.error) back(slug, here, account.error)
  const section = ['all', 'nursery_primary', 'secondary'].includes(t(fd, 'section')) ? t(fd, 'section') : 'all'
  const kind = KIND_PAGE[t(fd, 'kind')] ? t(fd, 'kind') : person.kind

  const { error, data } = await supabase.from('staff').update({
    title: orNull(t(fd, 'title')), surname, first_name: firstName, phone: orNull(t(fd, 'phone')), email: orNull(email), address: orNull(t(fd, 'address')),
    position: t(fd, 'position') || 'Teacher', section, kind,
  }).eq('school_id', school.id).eq('id', id).select('id')
  if (error || !data?.length) back(slug, here, 'Only the school’s management can change staff details.')

  if (canFinance && fd.has('salary')) {
    const pay = await supabase.from('staff_pay').upsert({
      staff_id: id, school_id: school.id, salary: Math.max(0, Number(t(fd, 'salary')) || 0), pay_period: ['week', 'month', 'year'].includes(t(fd, 'pay_period')) ? t(fd, 'pay_period') : 'month',
      tax_id: orNull(t(fd, 'tax_id')), bank_name: account.bank?.bank_name ?? null, account_number: account.bank?.account_number ?? null, account_name: account.bank?.account_name ?? null,
    })
    if (pay.error) back(slug, here, 'The details were saved, but the salary and bank account were not.')
  }

  // Roles and sign-ins are the school admin's to give.
  if (canAdmin && fd.has('roles_shown')) {
    const wanted = fd.getAll('roles').map(String).filter((r) => STAFF_ROLES.includes(r))
    let userId = person.user_id as string | null
    if ((wanted.length || password) && !userId) {
      if (!email || password.length < 8) back(slug, here, 'To give a role, this person needs a sign-in: enter their email and a starting password of 8 characters or more.')
      let admin
      try { admin = createAdminClient() } catch { back(slug, here, 'Sign-ins cannot be created yet: the server is missing its secret key.') }
      const made = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      if (made.error || !made.data.user) back(slug, here, /already/i.test(made.error?.message ?? '') ? 'An account with that email already exists.' : 'The sign-in could not be created.')
      userId = made.data.user.id
      const link = await supabase.from('staff').update({ user_id: userId }).eq('id', id)
      if (link.error) { await admin.auth.admin.deleteUser(userId); back(slug, here, 'The sign-in could not be linked to this person.') }
    } else if (password && userId) {
      let admin
      try { admin = createAdminClient() } catch { back(slug, here, 'The password cannot be changed yet: the server is missing its secret key.') }
      const changed = await admin.auth.admin.updateUserById(userId, { password })
      if (changed.error) back(slug, here, 'The password could not be changed.')
    }
    if (userId) {
      const { data: have } = await supabase.from('memberships').select('id, role, status').eq('school_id', school.id).eq('user_id', userId)
      const active = (have ?? []).filter((m) => m.status === 'active').map((m) => m.role as string)
      if (wanted.includes('principal') && !active.includes('principal')) {
        const { count } = await supabase.from('memberships').select('id', { count: 'exact', head: true }).eq('school_id', school.id).eq('role', 'principal').eq('status', 'active')
        if (count) back(slug, here, 'This school already has a principal. A school has one principal and any number of vice principals.')
      }
      // The school admin role itself is never added or removed here.
      const drop = (have ?? []).filter((m) => m.role !== 'admin' && m.role !== 'student' && !wanted.includes(m.role as string)).map((m) => m.id)
      if (drop.length) await supabase.from('memberships').delete().in('id', drop)
      const add = wanted.filter((r) => !(have ?? []).some((m) => m.role === r))
      if (add.length) {
        const res = await supabase.from('memberships').insert(add.map((role) => ({ school_id: school.id, user_id: userId, role, section })))
        if (res.error) back(slug, here, 'The details were saved, but the roles could not be changed.')
      }
      await supabase.from('memberships').update({ status: 'active', section }).eq('school_id', school.id).eq('user_id', userId).in('role', wanted)
    }
  }
  back(slug, KIND_PAGE[kind] ?? 'teach')
}

// ---------- promotion ----------
export async function promoteStudents(fd: FormData) {
  const slug = t(fd, 'slug')
  const from = t(fd, 'from')
  const to = t(fd, 'to')
  const page = `promo?from=${from}`
  const { supabase, school } = await getSchool(slug)
  const ids = fd.getAll('student').map(String).filter(Boolean)
  if (!ids.length) back(slug, page, 'Tick at least one student.')
  if (!to) back(slug, page, 'Choose where the ticked students are going.')
  if (to === from) back(slug, page, 'Choose a different class from the one they are in.')
  const change = to === 'leave' ? { status: 'inactive' } : { classroom_id: to }
  const { error, data } = await supabase.from('students').update(change).eq('school_id', school.id).eq('classroom_id', from).in('id', ids).select('id')
  if (error || !data?.length) back(slug, page, 'The students could not be moved. Only the school’s management can promote students.')
  redirect(`/school/${slug}/${page}&ok=${encodeURIComponent(to === 'leave' ? `${data.length} student(s) marked as left the school. Their records and results are kept.` : `${data.length} student(s) moved.`)}`)
}
