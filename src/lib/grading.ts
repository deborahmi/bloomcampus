export type Band = { grade: string; max: number; remark: string }
export type Scheme = { id: string; classroom_id: string | null; subject_id: string | null; from_year: number; to_year: number | null; ca1_max: number; exam_max: number; bands: Band[] }

// The prototype's default grades. "max" is the highest mark that earns the grade; 0 means the grade is skipped.
export const DEFAULT_BANDS: Band[] = [
  ['A+', 100, 'Outstanding'], ['A', 89, 'Excellent'], ['A-', 79, 'Very Good'], ['B+', 69, 'Very Good'], ['B', 64, 'Good'], ['B-', 59, 'Above Average'],
  ['C+', 54, 'Average'], ['C', 49, 'Satisfactory'], ['C-', 44, 'Below Average'], ['D+', 39, 'Marginal Pass'], ['D', 36, 'Weak Pass'], ['D-', 34, 'Minimum Pass'], ['E', 29, 'Poor'], ['F', 19, 'Fail'],
].map(([grade, max, remark]) => ({ grade: grade as string, max: max as number, remark: remark as string }))
export const DEFAULT_SCHEME: Scheme = { id: 'default', classroom_id: null, subject_id: null, from_year: 2000, to_year: null, ca1_max: 30, exam_max: 70, bands: DEFAULT_BANDS }

// The most specific set-up wins: class and subject, then subject, then class, then the whole school.
export function pickScheme(schemes: Scheme[], classroomId: string, subjectId: string, year: number): Scheme {
  const live = schemes.filter((s) => s.from_year <= year && (s.to_year === null || s.to_year >= year))
  const fits = (c: boolean, sub: boolean) => live.find((s) => (c ? s.classroom_id === classroomId : s.classroom_id === null) && (sub ? s.subject_id === subjectId : s.subject_id === null))
  return fits(true, true) ?? fits(false, true) ?? fits(true, false) ?? fits(false, false) ?? DEFAULT_SCHEME
}

export function gradeFor(total: number, bands: Band[]): Band {
  const used = bands.filter((b) => b.max > 0).sort((a, b) => a.max - b.max)
  return used.find((b) => total <= b.max) ?? used[used.length - 1] ?? { grade: '—', max: 100, remark: '' }
}

export const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`
