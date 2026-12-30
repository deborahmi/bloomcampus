'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { DEFAULT_BANDS, pickScheme, type Scheme } from '@/lib/grading'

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
  const ca = Number(t(fd, 'ca1_max'))
  const exam = Number(t(fd, 'exam_max'))
  if (!(ca >= 0 && exam > 0) || ca + exam !== 100) back(slug, 'grade', 'The test (CA) and exam marks must add up to 100.')
  const bands = DEFAULT_BANDS.map((b, i) => ({ grade: b.grade, max: Math.max(0, Math.min(100, Math.round(Number(t(fd, `max${i}`)) || 0))), remark: t(fd, `remark${i}`) }))
  bands[0].max = 100
  const used = bands.filter((b) => b.max > 0).map((b) => b.max)
  if (used.some((m, i) => i > 0 && m >= used[i - 1])) back(slug, 'grade', 'Each grade’s upper limit must be lower than the grade above it.')
  const from = Number(t(fd, 'from_year')) || new Date().getFullYear()
  const until = t(fd, 'to_year')
  const row = { school_id: school.id, classroom_id: t(fd, 'classroom_id') || null, subject_id: t(fd, 'subject_id') || null, from_year: from, to_year: /^\d{4}$/.test(until) ? Number(until) : null, ca1_max: ca, exam_max: exam, bands }
  const id = t(fd, 'id')
  const { error, data } = id
    ? await supabase.from('grading_schemes').update(row).eq('school_id', school.id).eq('id', id).select('id')
    : await supabase.from('grading_schemes').insert(row).select('id')
  back(slug, 'grade', error || !data?.length ? denied : undefined)
}

export async function copyScheme(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data: s } = await supabase.from('grading_schemes').select('classroom_id, subject_id, from_year, to_year, ca1_max, exam_max, bands').eq('school_id', school.id).eq('id', t(fd, 'id')).maybeSingle()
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
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, exam_max, bands').eq('school_id', school.id),
    supabase.from('students').select('id, first_name, surname').eq('school_id', school.id).eq('classroom_id', cs.classroom_id).eq('status', 'active'),
  ])
  const scheme = pickScheme((schemes ?? []) as Scheme[], cs.classroom_id, cs.subject_id, term.session_year)
  const rows = []
  for (const s of students ?? []) {
    const rawCa = t(fd, `ca:${s.id}`)
    const rawExam = t(fd, `ex:${s.id}`)
    if (!fd.has(`ca:${s.id}`)) continue
    const ca = rawCa === '' ? null : Number(rawCa)
    const exam = rawExam === '' ? null : Number(rawExam)
    const who = `${s.first_name} ${s.surname}`
    if ((ca !== null && !(ca >= 0 && ca <= Number(scheme.ca1_max))) || (ca !== null && Number.isNaN(ca))) back(slug, page, `${who}: the test (CA) mark must be from 0 to ${scheme.ca1_max}. Nothing was saved.`)
    if ((exam !== null && !(exam >= 0 && exam <= Number(scheme.exam_max))) || (exam !== null && Number.isNaN(exam))) back(slug, page, `${who}: the exam mark must be from 0 to ${scheme.exam_max}. Nothing was saved.`)
    rows.push({ school_id: school.id, term_id: term.id, student_id: s.id, class_subject_id: cs.id, ca, exam, updated_at: new Date().toISOString() })
  }
  if (!rows.length) back(slug, page, 'There are no students to save scores for.')
  const { error } = await supabase.from('scores').upsert(rows, { onConflict: 'term_id,student_id,class_subject_id' })
  back(slug, page, error ? 'These scores could not be saved. They may have been submitted already, or the subject is not yours.' : undefined, error ? undefined : 'Scores saved.')
}

export async function submitScores(fd: FormData) {
  const { slug, page, supabase, school, term, cs, userId } = await scoreContext(fd)
  const { error } = await supabase.from('score_locks').insert({ term_id: term.id, class_subject_id: cs.id, school_id: school.id, submitted_by: userId })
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
  back(slug, `report?term=${t(fd, 'term_id')}`, error || !data?.length ? 'Only the school’s management can publish or withdraw results.' : undefined, release ? 'Results published. Scores are now read-only.' : 'Results withdrawn. Scores can be corrected.')
}
