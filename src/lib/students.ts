// Students sign in with their school code, admission number and a password the school sets.
// Behind the scenes each student account has a made-up address that never receives mail.
const DOMAIN = process.env.STUDENT_LOGIN_DOMAIN ?? 'students.bloomcampus.invalid'

export function studentLoginEmail(schoolCode: string, admissionNo: string) {
  const clean = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `${clean(admissionNo)}@${clean(schoolCode)}.${DOMAIN}`
}
