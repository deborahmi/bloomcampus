import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { gradeFor, pickScheme, type Scheme } from './grading'

export type Line = { subject: string; ca: number | null; exam: number | null; total: number | null; grade: string; remark: string; caMax: number; examMax: number }
export type Result = { id: string; name: string; admission_no: string; lines: Line[]; average: number | null; position: number | null }

// Works out every student's results for one class in one term: totals, grades, average and class position.
export async function classResults(supabase: SupabaseClient, schoolId: string, classroomId: string, term: { id: string; session_year: number }) {
  const [{ data: students }, { data: taught }, { data: subjects }, { data: schemes }] = await Promise.all([
    supabase.from('students').select('id, surname, first_name, other_name, admission_no').eq('school_id', schoolId).eq('classroom_id', classroomId).eq('status', 'active').order('surname').order('first_name'),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', schoolId).eq('classroom_id', classroomId),
    supabase.from('subjects').select('id, name').eq('school_id', schoolId),
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, exam_max, bands').eq('school_id', schoolId),
  ])
  const ids = (taught ?? []).map((x) => x.id)
  const { data: scores } = ids.length ? await supabase.from('scores').select('student_id, class_subject_id, ca, exam').eq('term_id', term.id).in('class_subject_id', ids) : { data: [] }
  const name = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const list = [...(taught ?? [])].sort((a, b) => (name.get(a.subject_id) ?? '').localeCompare(name.get(b.subject_id) ?? ''))
  const results: Result[] = (students ?? []).map((s) => {
    const lines = list.map((x) => {
      const scheme = pickScheme((schemes ?? []) as Scheme[], classroomId, x.subject_id, term.session_year)
      const got = (scores ?? []).find((r) => r.student_id === s.id && r.class_subject_id === x.id)
      const has = !!got && (got.ca !== null || got.exam !== null)
      const total = has ? Number(got!.ca ?? 0) + Number(got!.exam ?? 0) : null
      const band = total === null ? null : gradeFor(total, scheme.bands)
      return { subject: name.get(x.subject_id) ?? 'Subject', ca: got?.ca ?? null, exam: got?.exam ?? null, total, grade: band?.grade ?? '—', remark: band?.remark ?? '', caMax: Number(scheme.ca1_max), examMax: Number(scheme.exam_max) }
    })
    const done = lines.filter((l) => l.total !== null)
    const average = done.length ? Math.round((done.reduce((sum, l) => sum + l.total!, 0) / done.length) * 10) / 10 : null
    return { id: s.id, name: [s.first_name, s.other_name, s.surname].filter(Boolean).join(' '), admission_no: s.admission_no, lines, average, position: null }
  })
  // Equal averages share a position.
  const ranked = results.filter((r) => r.average !== null).sort((a, b) => b.average! - a.average!)
  ranked.forEach((r, i) => { r.position = i > 0 && ranked[i - 1].average === r.average ? ranked[i - 1].position : i + 1 })
  return { results, ranked: ranked.length }
}
