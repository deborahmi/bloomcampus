// Whether a school is taking applications right now, worked out from its profile.
export type Prefs = { admDeadline: string; closeAfter: boolean; noAcceptAfter: boolean; remindDefaulters: boolean; studentsSeeReports: boolean }
export function prefsOf(profile: unknown): Prefs {
  const p = ((profile as { prefs?: unknown } | null)?.prefs ?? {}) as Record<string, unknown>
  return { admDeadline: typeof p.admDeadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.admDeadline) ? p.admDeadline : '', closeAfter: p.closeAfter !== false, noAcceptAfter: p.noAcceptAfter === true, remindDefaulters: p.remindDefaulters !== false, studentsSeeReports: p.studentsSeeReports !== false }
}
export function positionsOf(profile: unknown): string[] {
  const list = (profile as { positions?: unknown } | null)?.positions
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 40) : []
}
// `today` is YYYY-MM-DD. Student admission closes by itself the day after the deadline, if the school chose that.
export function admissionOpen(profile: unknown, today: string): { student: boolean; staff: boolean; deadlinePassed: boolean } {
  const p = (profile ?? {}) as Record<string, unknown>
  const prefs = prefsOf(profile)
  const deadlinePassed = !!prefs.admDeadline && today > prefs.admDeadline
  return { student: p.admS === true && !(prefs.closeAfter && deadlinePassed), staff: p.admF === true, deadlinePassed }
}
