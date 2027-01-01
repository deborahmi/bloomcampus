'use server'

import { MGMT, notify } from '@/lib/notify'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { DEFAULT_BANDS, pickScheme, type Scheme, caParts } from '@/lib/grading'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const denied = 'You do not have permission to do that.'

// ---------- grading system ----------
export async function saveScheme(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const [ca1, ca2, ca3] = ['ca1_max', 'ca2_max', 'ca3_max'].map((k) => Number(t(fd, k)) || 0)
  const exam = Number(t(fd, 'exam_max'))
  if (![ca1, ca2, ca3].every((x) => x >= 0) || !(exam > 0) || ca1 + ca2 + ca3 + exam !== 100) back(slug, 'grade', `The CA marks and the exam must add up to 100. They add up to ${ca1 + ca2 + ca3 + (exam || 0)}.`)
  const bands = DEFAULT_BANDS.map((b, i) => ({ grade: b.grade, max: Math.max(0, Math.min(100, Math.round(Number(t(fd, `max${i}`)) || 0))), remark: t(fd, `remark${i}`) }))
  bands[0].max = 100
  const used = bands.filter((b) => b.max > 0).map((b) => b.max)
  if (used.some((m, i) => i > 0 && m >= used[i - 1])) back(slug, 'grade', 'Each grade’s upper limit must be lower than the grade above it.')
  const from = Number(t(fd, 'from_year')) || new Date().getFullYear()
  const until = t(fd, 'to_year')
  const row = { school_id: school.id, classroom_id: t(fd, 'classroom_id') || null, subject_id: t(fd, 'subject_id') || null, from_year: from, to_year: /^\d{4}$/.test(until) ? Number(until) : null, ca1_max: ca1, ca2_max: ca2, ca3_max: ca3, exam_max: exam, bands }
  const id = t(fd, 'id')
  const { error, data } = id
    ? await supabase.from('grading_schemes').update(row).eq('school_id', school.id).eq('id', id).select('id')
    : await supabase.from('grading_schemes').insert(row).select('id')
  back(slug, 'grade', error || !data?.length ? denied : undefined)
}

export async function copyScheme(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data: s } = await supabase.from('grading_schemes').select('classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', school.id).eq('id', t(fd, 'id')).maybeSingle()
  if (!s) back(slug, 'grade', 'That grading set-up no longer exists.')
  const { error } = await supabase.from('grading_schemes').insert({ ...s, school_id: school.id })
  back(slug, 'grade', error ? denied : undefined)
}

export async function deleteScheme(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error } = await supabase.from('grading_schemes').delete().eq('school_id', school.id).eq('id', t(fd, 'id'))
  back(slug, 'grade', error ? denied : undefined)
}

// ---------- scores ----------
async function scoreContext(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = `${t(fd, 'page') === 'mysub' ? 'mysub' : 'scores'}?cs=${t(fd, 'cs')}`
  const ctx = await getSchool(slug)
  const [{ data: term }, { data: cs }] = await Promise.all([
    ctx.supabase.from('terms').select('id, session_year, results_released').eq('school_id', ctx.school.id).eq('is_current', true).maybeSingle(),
    ctx.supabase.from('class_subjects').select('id, classroom_id, subject_id').eq('school_id', ctx.school.id).eq('id', t(fd, 'cs')).maybeSingle(),
  ])
  if (!term) back(slug, page, 'Set the current term first, under Academic Terms.')
  if (!cs) back(slug, page, 'Choose a subject and class.')
  return { slug, page, ...ctx, term, cs }
}

export async function saveScores(fd: FormData) {
  const { slug, page, supabase, school, term, cs } = await scoreContext(fd)
  const [{ data: schemes }, { data: students }] = await Promise.all([
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', school.id),
    supabase.from('students').select('id, first_name, surname').eq('school_id', school.id).eq('classroom_id', cs.classroom_id).eq('status', 'active'),
  ])
  const scheme = pickScheme((schemes ?? []) as Scheme[], cs.classroom_id, cs.subject_id, term.session_year)
  const parts = caParts(scheme)
  const rows = []
  for (const s of students ?? []) {
    if (!fd.has(`ex:${s.id}`)) continue
    const who = `${s.first_name} ${s.surname}`
    const read = (name: string, label: string, max: number) => {
      const raw = t(fd, `${name}:${s.id}`)
      if (raw === '') return null
      const n = Number(raw)
      if (Number.isNaN(n) || !(n >= 0 && n <= max)) back(slug, page, `${who}: the ${label} mark must be from 0 to ${max}. Nothing was saved.`)
      return n
    }
    // Only the CA marks this school uses are written; the others are left as they are.
    const cas = Object.fromEntries(parts.map((p) => [p.key, read(p.key, p.label, p.max)]))
    rows.push({ school_id: school.id, term_id: term.id, student_id: s.id, class_subject_id: cs.id, ...cas, exam: read('ex', 'exam', Number(scheme.exam_max)), updated_at: new Date().toISOString() })
  }
  if (!rows.length) back(slug, page, 'There are no students to save scores for.')
  const { error } = await supabase.from('scores').upsert(rows, { onConflict: 'term_id,student_id,class_subject_id' })
  back(slug, page, error ? 'These scores could not be saved. They may have been submitted already, or the subject is not yours.' : undefined, error ? undefined : 'Scores saved.')
}

export async function submitScores(fd: FormData) {
  const { slug, page, supabase, school, term, cs, userId } = await scoreContext(fd)
  const { error } = await supabase.from('score_locks').insert({ term_id: term.id, class_subject_id: cs.id, school_id: school.id, submitted_by: userId })
  if (!error) await notify({ school: school.id, roles: MGMT, title: 'Scores submitted', body: 'A teacher has submitted scores for a subject.', go: 'scores' })
  back(slug, page, error && error.code !== '23505' ? denied : undefined, 'Scores submitted. They can no longer be changed unless the school reopens them.')
}

export async function reopenScores(fd: FormData) {
  const { slug, page, supabase, term, cs } = await scoreContext(fd)
  const { error, data } = await supabase.from('score_locks').delete().eq('term_id', term.id).eq('class_subject_id', cs.id).select('term_id')
  back(slug, page, error || !data?.length ? 'Only the school’s management can reopen submitted scores.' : undefined, 'Scores reopened for editing.')
}

// ---------- report cards ----------
export async function saveReportCard(fd: FormData) {
  const slug = t(fd, 'slug')
  const student = t(fd, 'student_id')
  const term = t(fd, 'term_id')
  const page = `report/${student}?term=${term}`
  const { supabase, school, canManage } = await getSchool(slug)
  const { data: s } = await supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('id', student).maybeSingle()
  if (!s) back(slug, 'report', 'That student no longer exists.')
  const open = t(fd, 'times_open') === '' ? null : Math.max(0, Math.floor(Number(t(fd, 'times_open')) || 0))
  const present = t(fd, 'times_present') === '' ? null : Math.max(0, Math.floor(Number(t(fd, 'times_present')) || 0))
  if (open !== null && present !== null && present > open) back(slug, page, 'Times present cannot be more than the times the school opened.')
  const row: Record<string, unknown> = {
    school_id: school.id, term_id: term, student_id: student, classroom_id: t(fd, 'classroom_id') || s.classroom_id,
    teacher_comment: t(fd, 'teacher_comment') || null, times_open: open, times_present: present, teacher_signed: fd.get('teacher_signed') === 'on',
  }
  // Only management writes the head's comment and signature; a teacher saving the card leaves them as they are.
  if (canManage) { row.head_comment = t(fd, 'head_comment') || null; row.head_signed = fd.get('head_signed') === 'on' }
  const { error } = await supabase.from('report_cards').upsert(row, { onConflict: 'term_id,student_id' })
  back(slug, page, error ? denied : undefined, error ? undefined : 'Report card saved.')
}

export async function setResultsReleased(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const release = t(fd, 'release') === 'yes'
  const { error, data } = await supabase.from('terms').update({ results_released: release }).eq('school_id', school.id).eq('id', t(fd, 'term_id')).select('id')
  if (release && !error && data?.length) await notify({ school: school.id, roles: ['student'], title: 'Results are out', body: 'Report cards are ready to view.', go: 'srep' })
  back(slug, `report?term=${t(fd, 'term_id')}`, error || !data?.length ? 'Only the school’s management can publish or withdraw results.' : undefined, release ? 'Results published. Scores are now read-only.' : 'Results withdrawn. Scores can be corrected.')
}

// ---------- timetable ----------
export async function saveTimes(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = `tt?class=${t(fd, 'class')}`
  const { supabase, school } = await getSchool(slug)
  const time = (k: string) => (/^([01]\d|2[0-3]):[0-5]\d/.test(t(fd, k)) ? t(fd, k).slice(0, 5) : '')
  const num = (k: string) => Math.floor(Number(t(fd, k)))
  const row = {
    school_id: school.id, first_period: time('first_period'), closes: time('closes'), friday_closes: time('friday_closes'),
    period_minutes: num('period_minutes'), friday_minutes: num('friday_minutes'), long_break_after: num('long_break_after'), long_break_minutes: num('long_break_minutes'),
    short_break_after: num('short_break_after'), short_break_minutes: num('short_break_minutes'),
    assembly_minutes: num('assembly_minutes'), friday_break_after: num('friday_break_after'),
    activities: [...new Set(t(fd, 'activities').split(/[,\n]+/).map((a) => a.trim().slice(0, 40)).filter(Boolean))].slice(0, 30),
  }
  if (!row.first_period || !row.closes || !row.friday_closes) back(slug, page, 'Enter the start and closing times.')
  if (row.closes <= row.first_period || row.friday_closes <= row.first_period) back(slug, page, 'Closing time must be after the first period starts.')
  if (!(row.period_minutes >= 10 && row.period_minutes <= 180 && row.friday_minutes >= 10 && row.friday_minutes <= 180)) back(slug, page, 'A period must be from 10 to 180 minutes long.')
  if ([row.long_break_after, row.short_break_after].some((n) => !(n >= 0 && n <= 20)) || [row.long_break_minutes, row.short_break_minutes].some((n) => !(n >= 0 && n <= 180))) back(slug, page, 'Check the break settings: the period number is 0 to 20, and the length 0 to 180 minutes.')
  if (!(row.assembly_minutes >= 0 && row.assembly_minutes <= 120) || !(row.friday_break_after >= 0 && row.friday_break_after <= 20)) back(slug, page, 'Check the assembly minutes and the Friday break.')
  const { error, data } = await supabase.from('timetable_settings').upsert(row).select('school_id')
  back(slug, page, error || !data?.length ? denied : undefined, 'Period times saved. Every class’s times have been worked out again.')
}

export async function saveTimetable(fd: FormData) {
  const slug = t(fd, 'slug')
  const room = t(fd, 'class')
  const page = `tt?class=${room}`
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, page, denied)
  const { data: taught } = await supabase.from('class_subjects').select('id').eq('school_id', school.id).eq('classroom_id', room)
  const allowed = new Set((taught ?? []).map((x) => x.id))
  const rows = []
  for (const [key, value] of fd.entries()) {
    const m = /^slot:([1-5]):(\d{1,2})$/.exec(key)
    if (!m || !value) continue
    const slot = { school_id: school.id, classroom_id: room, weekday: Number(m[1]), period: Number(m[2]) }
    // A period holds either one of the class's subjects, or an activity such as Clubs or Debate.
    if (String(value).startsWith('act:')) { rows.push({ ...slot, class_subject_id: null, label: String(value).slice(4).trim().slice(0, 40) }); continue }
    if (!allowed.has(String(value))) back(slug, page, 'One of the subjects is not taught in this class. Nothing was saved.')
    rows.push({ ...slot, class_subject_id: String(value), label: null })
  }
  const cleared = await supabase.from('timetable_slots').delete().eq('school_id', school.id).eq('classroom_id', room)
  if (cleared.error) back(slug, page, denied)
  if (rows.length) {
    const { error } = await supabase.from('timetable_slots').insert(rows)
    if (error) back(slug, page, 'The timetable could not be saved. Please try again.')
  }
  back(slug, page, undefined, 'Timetable saved.')
}

// Puts one activity in the same period for every class, for things the whole school does together.
export async function setActivityForAll(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = `tt?class=${t(fd, 'class')}`
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, page, denied)
  const label = t(fd, 'activity').slice(0, 40)
  const weekday = Number(t(fd, 'weekday'))
  const period = Math.floor(Number(t(fd, 'period')))
  if (!label || !(weekday >= 1 && weekday <= 5) || !(period >= 1 && period <= 20)) back(slug, page, 'Choose the activity, the day and the period.')
  const { data: rooms } = await supabase.from('classrooms').select('id').eq('school_id', school.id)
  if (!rooms?.length) back(slug, page, 'There are no classrooms yet.')
  const { error } = await supabase.from('timetable_slots').upsert(rooms.map((r) => ({ school_id: school.id, classroom_id: r.id, weekday, period, class_subject_id: null, label })), { onConflict: 'classroom_id,weekday,period' })
  back(slug, page, error ? 'The activity could not be saved. Please try again.' : undefined, `${label} is now in period ${period} for every class. Any subject that was in that period has been replaced.`)
}
