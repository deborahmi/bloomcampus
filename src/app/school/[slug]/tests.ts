'use server'

import { planStanding } from '@/lib/billing'
import { notify } from '@/lib/notify'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { feeLock } from '@/lib/fees-data'
import { caFrom, mark, readQuestions, type Question } from '@/lib/cbt'
import { pickScheme, type Scheme } from '@/lib/grading'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const notYours = 'You can only do that for a test in a subject you teach.'

// ---------- staff: write, verify and remove tests ----------
export async function saveTest(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const title = t(fd, 'title')
  const cs = t(fd, 'class_subject_id')
  const minutes = Math.round(Number(t(fd, 'minutes')))
  if (!title) back(slug, 'cbt', 'Enter the test title.')
  if (!cs) back(slug, 'cbt', 'Choose the class and subject.')
  if (!(minutes >= 1 && minutes <= 300)) back(slug, 'cbt', 'The duration must be between 1 and 300 minutes.')
  let raw: unknown = null
  try { raw = JSON.parse(String(fd.get('questions') ?? '[]')) } catch { /* handled below */ }
  const { questions, error: problem } = readQuestions(raw)
  if (problem) back(slug, 'cbt', problem)
  const id = t(fd, 'id')
  // New or edited tests always go back to Pending until management verifies them.
  const row = { title, class_subject_id: cs, minutes, calculator: fd.get('calculator') === 'on', questions, status: 'pending' }
  if (id) {
    const { count } = await supabase.from('cbt_attempts').select('test_id', { count: 'exact', head: true }).eq('test_id', id)
    if (count) back(slug, 'cbt', 'Students have already taken this test, so its questions can no longer be changed. Make a new test instead.')
    const { data, error } = await supabase.from('cbt_tests').update(row).eq('school_id', school.id).eq('id', id).select('id')
    back(slug, 'cbt', error || !data?.length ? notYours : undefined, 'Test saved. It is Pending until it is verified.')
  }
  const { data: term } = await supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle()
  if (!term) back(slug, 'cbt', 'Set the current term first, under Academics, then Academic Terms.')
  const { data, error } = await supabase.from('cbt_tests').insert({ ...row, school_id: school.id, term_id: term.id, created_by: userId }).select('id')
  back(slug, 'cbt', error || !data?.length ? notYours : undefined, 'Test saved. It is Pending until it is verified.')
}

export async function verifyTest(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, 'cbt', 'Only the admin, principal, vice principal or head teacher can verify a test.')
  const { data, error } = await supabase.from('cbt_tests').update({ status: 'verified' }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('id, title, class_subject_id')
  if (!error && data?.length) {
    const { data: link } = await supabase.from('class_subjects').select('classroom_id').eq('school_id', school.id).eq('id', data[0].class_subject_id).maybeSingle()
    if (link) await notify({ school: school.id, roles: ['student'], classroom: link.classroom_id, title: 'New online test', body: data[0].title, go: 'stest' })
  }
  back(slug, 'cbt', error || !data?.length ? 'The test could not be verified.' : undefined, 'Test verified. Students in that class can now take it.')
}

export async function toggleCalculator(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data: test } = await supabase.from('cbt_tests').select('calculator, status').eq('school_id', school.id).eq('id', t(fd, 'id')).maybeSingle()
  if (!test) back(slug, 'cbt', 'That test was not found.')
  // The status is sent back unchanged, so switching the calculator does not un-verify the test.
  const { data, error } = await supabase.from('cbt_tests').update({ calculator: !test.calculator, status: test.status }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'cbt', error || !data?.length ? notYours : undefined)
}

export async function deleteTest(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data, error } = await supabase.from('cbt_tests').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'cbt', error || !data?.length ? notYours : undefined, 'Test removed, with its results.')
}

// ---------- students: sit a test ----------
// Finds the signed-in student and a verified test that belongs to their own class. Everything is read by
// the server with full access, because students are not allowed to read the tests table (it holds the answers).
async function sitting(slug: string, testId: string) {
  const ctx = await getSchool(slug)
  const { data: me } = await ctx.supabase.from('students').select('id, classroom_id').eq('school_id', ctx.school.id).eq('user_id', ctx.userId).maybeSingle()
  if (!me) back(slug, 'stest', 'Only a student’s own sign-in can take a test.')
  let admin
  try { admin = createAdminClient() } catch { back(slug, 'stest', 'Tests cannot be taken yet: the server is missing its secret key.') }
  const { data: test } = await admin.from('cbt_tests').select('id, title, minutes, calculator, questions, class_subject_id, term_id, status, class_subjects!inner ( classroom_id, subject_id )').eq('school_id', ctx.school.id).eq('id', testId).maybeSingle()
  const link = test?.class_subjects as unknown as { classroom_id: string; subject_id: string } | undefined
  if (!test || test.status !== 'verified' || link?.classroom_id !== me.classroom_id) back(slug, 'stest', 'That test is not available for your class.')
  const { data: attempt } = await admin.from('cbt_attempts').select('started_at, finished_at').eq('test_id', test.id).eq('student_id', me.id).maybeSingle()
  return { ctx, admin, me, test: { ...test, questions: (test.questions ?? []) as Question[], classroom_id: link!.classroom_id, subject_id: link!.subject_id }, attempt }
}

export async function startTest(fd: FormData) {
  const slug = t(fd, 'slug')
  const s = await sitting(slug, t(fd, 'id'))
  if (s.attempt?.finished_at) back(slug, 'stest', 'You have already taken this test. Each test can be taken once.')
  if (!s.attempt) {
    // A test already begun can be finished; a new one cannot start while the school's plan is overdue.
    if (!s.ctx.isOwner && (await planStanding(s.ctx.school)).locked) back(slug, 'stest', 'Online tests are not available right now. Please contact the school office.')
    if (await feeLock(s.ctx.supabase, s.ctx.school.id, s.me.id, 'cbt')) back(slug, 'stest', 'Online tests are locked until more of this term’s fees are paid.')
    const { error } = await s.admin.from('cbt_attempts').insert({ test_id: s.test.id, student_id: s.me.id, school_id: s.ctx.school.id })
    if (error) back(slug, 'stest', 'The test could not be started. Please try again.')
  }
  redirect(`/school/${slug}/stest/${s.test.id}`)
}

export async function submitTest(fd: FormData) {
  const slug = t(fd, 'slug')
  const s = await sitting(slug, t(fd, 'id'))
  if (!s.attempt) back(slug, 'stest', 'Start the test first.')
  if (s.attempt.finished_at) back(slug, 'stest', 'You have already taken this test. Each test can be taken once.')
  let answers: unknown = []
  try { answers = JSON.parse(String(fd.get('answers') ?? '[]')) } catch { /* marked as no answers */ }
  const { score, total, picked } = mark(s.test.questions, answers)

  // The score becomes the student's CA for that subject, but only when no CA has been entered yet
  // and the subject's scores are still open, so a teacher's own entry is never overwritten.
  let ca: number | null = null
  const [{ data: term }, { data: lock }, { data: have }, { data: schemes }] = await Promise.all([
    s.admin.from('terms').select('session_year, results_released').eq('id', s.test.term_id).maybeSingle(),
    s.admin.from('score_locks').select('term_id').eq('term_id', s.test.term_id).eq('class_subject_id', s.test.class_subject_id).maybeSingle(),
    s.admin.from('scores').select('id, ca').eq('term_id', s.test.term_id).eq('student_id', s.me.id).eq('class_subject_id', s.test.class_subject_id).maybeSingle(),
    s.admin.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', s.ctx.school.id),
  ])
  if (term && !term.results_released && !lock && (have?.ca === null || have?.ca === undefined)) {
    const scheme = pickScheme((schemes ?? []) as Scheme[], s.test.classroom_id, s.test.subject_id, term.session_year)
    const worth = caFrom(score, total, Number(scheme.ca1_max))
    const saved = !(Number(scheme.ca1_max) > 0)
      ? { error: null, data: [] as { id: string }[] }
      : have
      ? await s.admin.from('scores').update({ ca: worth, updated_at: new Date().toISOString() }).eq('id', have.id).is('ca', null).select('id')
      : await s.admin.from('scores').insert({ school_id: s.ctx.school.id, term_id: s.test.term_id, student_id: s.me.id, class_subject_id: s.test.class_subject_id, ca: worth }).select('id')
    if (!saved.error && saved.data?.length) ca = worth
  }
  const { data, error } = await s.admin.from('cbt_attempts').update({ finished_at: new Date().toISOString(), answers: picked, score, total, ca_saved: ca }).eq('test_id', s.test.id).eq('student_id', s.me.id).is('finished_at', null).select('test_id')
  if (error || !data?.length) back(slug, 'stest', 'Your answers could not be saved. Please tell your teacher.')
  back(slug, 'stest', undefined, `Test finished. You scored ${score} out of ${total}.${ca !== null ? ` It has been saved as your first CA: ${ca}.` : ''}`)
}
