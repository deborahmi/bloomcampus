'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, fd: FormData, error?: string, ok?: string): never {
  const room = t(fd, 'view')
  const q = new URLSearchParams({ ...(room ? { class: room } : {}), ...(error ? { error } : ok ? { ok } : {}) })
  redirect(`/school/${slug}/subj${q.size ? `?${q}` : ''}`)
}
const denied = 'Only the school’s management can change subjects.'

// "Add Subject": puts a subject into one class, or into every class, with its teacher.
// A subject that does not exist yet is created; several names can be given, separated by commas.
export async function addSubjectToClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, fd, denied)
  const names = [...new Map(t(fd, 'name').split(/[\n,]+/).map((n) => n.trim()).filter(Boolean).map((n) => [n.toLowerCase(), n])).values()]
  if (!names.length) back(slug, fd, 'Type the subject’s name.')
  const where = t(fd, 'classroom_id')
  const teacher = t(fd, 'teacher_id') || null
  const status = t(fd, 'status') === 'inactive' ? 'inactive' : 'active'
  const [{ data: rooms }, { data: have }] = await Promise.all([
    supabase.from('classrooms').select('id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
  ])
  const targets = where === 'all' ? (rooms ?? []).map((r) => r.id as string) : (rooms ?? []).filter((r) => r.id === where).map((r) => r.id as string)
  if (!targets.length) back(slug, fd, where === 'all' ? 'Add classrooms first, under Academics, then Classrooms.' : 'Choose the class.')

  const known = new Map((have ?? []).map((s) => [(s.name as string).toLowerCase(), s.id as string]))
  const fresh = names.filter((n) => !known.has(n.toLowerCase()))
  if (fresh.length) {
    const { data, error } = await supabase.from('subjects').insert(fresh.map((name) => ({ school_id: school.id, name, status }))).select('id, name')
    if (error || !data?.length) back(slug, fd, denied)
    for (const s of data) known.set((s.name as string).toLowerCase(), s.id as string)
  }
  const ids = names.map((n) => known.get(n.toLowerCase())!)
  await supabase.from('subjects').update({ status }).eq('school_id', school.id).in('id', ids)

  const { data: links } = await supabase.from('class_subjects').select('id, classroom_id, subject_id').eq('school_id', school.id).in('subject_id', ids)
  const linked = new Map((links ?? []).map((l) => [`${l.classroom_id}:${l.subject_id}`, l.id as string]))
  const add = targets.flatMap((classroom_id) => ids.filter((subject_id) => !linked.has(`${classroom_id}:${subject_id}`)).map((subject_id) => ({ school_id: school.id, classroom_id, subject_id, teacher_id: teacher })))
  if (add.length) {
    const { error } = await supabase.from('class_subjects').insert(add)
    if (error) back(slug, fd, denied)
  }
  // Where the subject was already in the class, a chosen teacher replaces the old one; "unassigned" changes nothing.
  const already = targets.flatMap((c) => ids.map((s) => linked.get(`${c}:${s}`))).filter(Boolean) as string[]
  if (teacher && already.length) await supabase.from('class_subjects').update({ teacher_id: teacher }).eq('school_id', school.id).in('id', already)
  const what = names.length === 1 ? names[0] : `${names.length} subjects`
  back(slug, fd, undefined, add.length ? `${what} added to ${targets.length === 1 ? 'the class' : `${targets.length} classes`}.` : `${what} ${names.length === 1 ? 'was' : 'were'} already there${teacher ? '; the teacher has been updated' : ''}.`)
}

// "Edit" on one row: the subject's name and status (these apply wherever the subject is taught) and this class's teacher.
export async function editSubjectInClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, fd, denied)
  const name = t(fd, 'name')
  if (!name) back(slug, fd, 'Enter the subject’s name.')
  const subject = await supabase.from('subjects').update({ name, status: t(fd, 'status') === 'inactive' ? 'inactive' : 'active' }).eq('school_id', school.id).eq('id', t(fd, 'subject_id')).select('id')
  if (subject.error?.code === '23505') back(slug, fd, 'Another subject already has that name.')
  if (subject.error || !subject.data?.length) back(slug, fd, denied)
  const link = t(fd, 'id')
  if (link) {
    const { error } = await supabase.from('class_subjects').update({ teacher_id: t(fd, 'teacher_id') || null }).eq('school_id', school.id).eq('id', link)
    if (error) back(slug, fd, 'The subject was saved, but the teacher could not be changed.')
  }
  back(slug, fd, undefined, 'Saved.')
}

// "✕" on one row: takes the subject out of that class. The subject itself stays for the other classes.
export async function removeSubjectFromClass(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, fd, denied)
  const id = t(fd, 'id')
  const { count } = await supabase.from('scores').select('id', { count: 'exact', head: true }).eq('class_subject_id', id)
  if (count) back(slug, fd, 'Scores have been entered for this subject in this class, so it cannot be removed. Set its status to Inactive instead.')
  const { error, data } = await supabase.from('class_subjects').delete().eq('school_id', school.id).eq('id', id).select('subject_id')
  if (error || !data?.length) back(slug, fd, denied)
  // A subject left in no class at all is removed too, so the list does not fill with leftovers.
  const { count: left } = await supabase.from('class_subjects').select('id', { count: 'exact', head: true }).eq('subject_id', data[0].subject_id)
  if (!left) await supabase.from('subjects').delete().eq('school_id', school.id).eq('id', data[0].subject_id)
  back(slug, fd, undefined, 'Subject removed from the class.')
}

export async function removeUnusedSubject(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('subjects').delete().eq('school_id', school.id).eq('id', t(fd, 'subject_id')).select('id')
  back(slug, fd, error || !data?.length ? 'That subject is still used in a class, so it was not removed.' : undefined)
}
