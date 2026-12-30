export type Band = { grade: string; max: number; remark: string }
export type Scheme = { id: string; classroom_id: string | null; subject_id: string | null; from_year: number; to_year: number | null; ca1_max: number; ca2_max: number; ca3_max: number; exam_max: number; bands: Band[] }

// The prototype's default grades. "max" is the highest mark that earns the grade; 0 means the grade is skipped.
export const DEFAULT_BANDS: Band[] = [
  ['A+', 100, 'Outstanding'], ['A', 89, 'Excellent'], ['A-', 79, 'Very Good'], ['B+', 69, 'Very Good'], ['B', 64, 'Good'], ['B-', 59, 'Above Average'],
  ['C+', 54, 'Average'], ['C', 49, 'Satisfactory'], ['C-', 44, 'Below Average'], ['D+', 39, 'Marginal Pass'], ['D', 36, 'Weak Pass'], ['D-', 34, 'Minimum Pass'], ['E', 29, 'Poor'], ['F', 19, 'Fail'],
].map(([grade, max, remark]) => ({ grade: grade as string, max: max as number, remark: remark as string }))
export const DEFAULT_SCHEME: Scheme = { id: 'default', classroom_id: null, subject_id: null, from_year: 2000, to_year: null, ca1_max: 30, ca2_max: 0, ca3_max: 0, exam_max: 70, bands: DEFAULT_BANDS }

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

// A school uses one, two or three CA marks. A CA whose maximum is 0 is not used.
// In the scores table the 1st CA is the column "ca", then "ca2" and "ca3".
export type CaKey = 'ca' | 'ca2' | 'ca3'
export type CaPart = { key: CaKey; label: string; max: number }
export function caParts(scheme: Pick<Scheme, 'ca1_max' | 'ca2_max' | 'ca3_max'>): CaPart[] {
  const used = ([['ca', scheme.ca1_max, 1], ['ca2', scheme.ca2_max, 2], ['ca3', scheme.ca3_max, 3]] as [CaKey, number, number][]).filter(([, max]) => Number(max) > 0)
  return used.map(([key, max, n]) => ({ key, max: Number(max), label: used.length === 1 ? 'CA' : `CA ${n}` }))
}
// The CA marks added together, counting only the ones the school uses. Null when none has been entered.
export function caSum(row: Partial<Record<CaKey, number | null>> | null | undefined, parts: CaPart[]): number | null {
  const got = parts.map((p) => row?.[p.key]).filter((v) => v !== null && v !== undefined)
  return got.length ? Math.round(got.reduce((n: number, v) => n + Number(v), 0) * 100) / 100 : null
}
