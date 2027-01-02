'use server'

import { notify } from '@/lib/notify'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)

// ---------- homework ----------
export async function saveHomework(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const cs = t(fd, 'class_subject_id')
  const due = t(fd, 'due_on')
  const texts = fd.getAll('task').map((x) => String(x).trim())
  const marks = fd.getAll('marks').map((x) => Math.max(0, Number(x) || 0))
  const tasks = texts.map((text, i) => ({ text, marks: marks[i] ?? 0 })).filter((x) => x.text)
  if (!cs) back(slug, 'hw', 'Choose the class and subject.')
  if (!isDay(due)) back(slug, 'hw', 'Choose the due date.')
  if (!tasks.length) back(slug, 'hw', 'Write at least one task.')
  const id = t(fd, 'id')
  if (id) {
    // Changing homework: the class and subject stay as they were, so scores already in its register still fit.
    const { data, error } = await supabase.from('homework').update({ due_on: due, calculator: fd.get('calculator') === 'on', tasks }).eq('school_id', school.id).eq('id', id).select('id')
    back(slug, 'hw', error || !data?.length ? 'You can only change homework for a subject you teach.' : undefined)
  }
  const { error } = await supabase.from('homework').insert({ school_id: school.id, class_subject_id: cs, due_on: due, calculator: fd.get('calculator') === 'on', tasks, created_by: userId })
  if (!error) {
    const { data: link } = await supabase.from('class_subjects').select('classroom_id').eq('school_id', school.id).eq('id', cs).maybeSingle()
    if (link) await notify({ school: school.id, roles: ['student'], classroom: link.classroom_id, title: 'New homework', body: `${tasks[0].text.slice(0, 80)} · due ${due}`, go: 'shw' })
  }
  back(slug, 'hw', error ? 'You can only set homework for a subject you teach.' : undefined)
}

export async function deleteHomework(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('homework').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'hw', error || !data?.length ? 'You can only remove homework for a subject you teach.' : undefined)
}

// ---------- daily report ----------
export async function saveDailyReport(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const body = t(fd, 'body')
  const room = t(fd, 'classroom_id')
  if (!room || !body) back(slug, 'daily', 'Choose the class and write the report.')
  const { error } = await supabase.from('daily_reports').insert({ school_id: school.id, classroom_id: room, body, report_date: isDay(t(fd, 'report_date')) ? t(fd, 'report_date') : new Date().toISOString().slice(0, 10), created_by: userId })
  back(slug, 'daily', error ? 'The report could not be saved.' : undefined)
}

export async function deleteDailyReport(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('daily_reports').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'daily', error || !data?.length ? 'You can only remove your own reports.' : undefined)
}

// ---------- registers ----------
export async function saveRegister(fd: FormData) {
  const slug = t(fd, 'slug')
  const day = t(fd, 'day')
  const room = t(fd, 'class')
  const page = `qr?tab=students&day=${day}&class=${room}`
  const { supabase, school, userId } = await getSchool(slug)
  if (!isDay(day)) back(slug, 'qr?tab=students', 'Choose the date.')
  if (day > new Date().toISOString().slice(0, 10)) back(slug, page, 'The register cannot be marked for a day that has not come.')
  const { data: students } = await supabase.from('students').select('id').eq('school_id', school.id).eq('classroom_id', room).eq('status', 'active')
  const rows = (students ?? []).map((s) => ({ student_id: s.id, day, school_id: school.id, status: t(fd, `m:${s.id}`), marked_by: userId })).filter((r) => ['present', 'late', 'absent'].includes(r.status))
  if (!rows.length) back(slug, page, 'There is nobody to mark in this class.')
  const { error } = await supabase.from('attendance').upsert(rows, { onConflict: 'student_id,day' })
  back(slug, page, error ? 'Only the class teacher of this class, or the school’s management, can mark its register.' : undefined, 'Register saved.')
}

export async function saveTimeBook(fd: FormData) {
  const slug = t(fd, 'slug')
  const day = t(fd, 'day')
  const page = `qr?tab=staff&day=${day}`
  const { supabase, school } = await getSchool(slug)
  if (!isDay(day)) back(slug, 'qr?tab=staff', 'Choose the date.')
  const { data: staff } = await supabase.from('staff').select('id').eq('school_id', school.id).eq('status', 'active')
  const time = (v: string) => (/^([01]\d|2[0-3]):[0-5]\d/.test(v) ? v.slice(0, 5) : null)
  const rows = []
  const cleared: string[] = []
  for (const s of staff ?? []) {
    const time_in = time(t(fd, `in:${s.id}`))
    const time_out = time(t(fd, `out:${s.id}`))
    if (time_in && time_out && time_out <= time_in) back(slug, page, 'A time out must be later than the time in.')
    if (time_in || time_out) rows.push({ staff_id: s.id, day, school_id: school.id, time_in, time_out })
    else cleared.push(s.id)
  }
  if (rows.length) {
    const { error } = await supabase.from('staff_attendance').upsert(rows, { onConflict: 'staff_id,day' })
    if (error) back(slug, page, 'Only the school’s management can keep the staff time book.')
  }
  if (cleared.length) await supabase.from('staff_attendance').delete().eq('school_id', school.id).eq('day', day).in('staff_id', cleared)
  back(slug, page, undefined, 'Time book saved.')
}

// The homework register: a score for each student, out of the homework's total marks. An empty box clears the score.
export async function saveHomeworkScores(fd: FormData) {
  const slug = t(fd, 'slug')
  const id = t(fd, 'id')
  const page = `hw/${id}`
  const { supabase, school } = await getSchool(slug)
  const { data: hw } = await supabase.from('homework').select('id, class_subject_id, tasks').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!hw) back(slug, 'hw', 'That homework was not found.')
  const total = ((hw.tasks ?? []) as { marks: number }[]).reduce((n, x) => n + (Number(x.marks) || 0), 0)
  const { data: link } = await supabase.from('class_subjects').select('classroom_id').eq('school_id', school.id).eq('id', hw.class_subject_id).maybeSingle()
  const { data: students } = await supabase.from('students').select('id').eq('school_id', school.id).eq('classroom_id', link?.classroom_id ?? '').eq('status', 'active').limit(2000)
  const keep: { homework_id: string; student_id: string; school_id: string; score: number }[] = []
  const clear: string[] = []
  for (const s of students ?? []) {
    const raw = t(fd, `score:${s.id}`)
    if (raw === '') { clear.push(s.id); continue }
    const score = Math.round(Number(raw) * 10) / 10
    if (!(score >= 0 && score <= total)) back(slug, page, `Each score must be from 0 to ${total}.`)
    keep.push({ homework_id: hw.id, student_id: s.id, school_id: school.id, score })
  }
  const saved = keep.length ? await supabase.from('homework_scores').upsert(keep).select('student_id') : { error: null, data: [] }
  if (saved.error || (keep.length && !saved.data?.length)) back(slug, page, 'Only the subject teacher or the school’s management can fill this register.')
  if (clear.length) await supabase.from('homework_scores').delete().eq('homework_id', hw.id).in('student_id', clear)
  back(slug, page, undefined)
}
