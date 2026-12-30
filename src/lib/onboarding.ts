// Reading and checking uploaded sheets. No database code here, so the rules can be tested on their own.
export type Cell = string | number | boolean | Date | null | undefined
export type Row = Record<string, string> & { _line: string }
type Column = { key: string; title: string; required?: boolean; also?: string[]; sample: string }

export const SHEETS: Record<string, { title: string; needsTerm?: boolean; help: string; columns: Column[] }> = {
  classes: { title: 'Classrooms', help: 'One row per class. Do this first.', columns: [
    { key: 'name', title: 'Class', required: true, also: ['classroom', 'class name'], sample: 'JSS 1' },
    { key: 'level', title: 'Level', required: true, sample: 'Secondary' },
    { key: 'stream', title: 'Stream', sample: '' },
  ] },
  subjects: { title: 'Subjects', help: 'One row per subject. Under Classes, write All, or the class names separated by commas.', columns: [
    { key: 'name', title: 'Subject', required: true, also: ['subject name'], sample: 'Mathematics' },
    { key: 'classes', title: 'Classes', also: ['class'], sample: 'All' },
  ] },
  staff: { title: 'Teachers and other staff', help: 'One row per person. Type is Teacher, Accountant or Admin. Sign-ins are created later, on each staff page.', columns: [
    { key: 'title', title: 'Title', sample: 'Mrs' },
    { key: 'first_name', title: 'First name', required: true, also: ['firstname'], sample: 'Yemi' },
    { key: 'surname', title: 'Surname', required: true, also: ['last name', 'lastname'], sample: 'Adams' },
    { key: 'position', title: 'Role', also: ['job title', 'position'], sample: 'Class teacher' },
    { key: 'kind', title: 'Type', sample: 'Teacher' },
    { key: 'phone', title: 'Phone', sample: '08031112222' },
    { key: 'email', title: 'Email', sample: '' },
    { key: 'address', title: 'Address', also: ['home address'], sample: '' },
    { key: 'salary', title: 'Salary', sample: '' },
    { key: 'bank_name', title: 'Bank name', also: ['bank'], sample: '' },
    { key: 'account_number', title: 'Account number', also: ['account no', 'acct no'], sample: '' },
    { key: 'account_name', title: 'Account name', sample: '' },
  ] },
  students: { title: 'Students / pupils', help: 'One row per student. The class must already exist. Parents are created for you and matched by phone number.', columns: [
    { key: 'admission_no', title: 'Admission number', required: true, also: ['admission no', 'adm no', 'reg no', 'registration number'], sample: '0001' },
    { key: 'surname', title: 'Surname', required: true, also: ['last name', 'lastname'], sample: 'Johnson' },
    { key: 'first_name', title: 'First name', required: true, also: ['firstname'], sample: 'Tola' },
    { key: 'other_name', title: 'Other name', also: ['middle name', 'other names'], sample: '' },
    { key: 'gender', title: 'Gender', required: true, also: ['sex'], sample: 'Female' },
    { key: 'date_of_birth', title: 'Date of birth', also: ['dob', 'birth date'], sample: '2016-05-14' },
    { key: 'class', title: 'Class', required: true, also: ['classroom'], sample: 'JSS 1' },
    { key: 'residence', title: 'Day or boarding', also: ['day/boarding', 'boarding'], sample: 'Day' },
    { key: 'address', title: 'Address', also: ['home address'], sample: '' },
    { key: 'parent_name', title: 'Parent name', required: true, also: ['parent', 'guardian', 'parent/guardian'], sample: 'Mr. Ade Johnson' },
    { key: 'parent_phone', title: 'Parent phone', also: ['guardian phone', 'phone'], sample: '08031112222' },
  ] },
  scores: { title: 'Scores for a term', needsTerm: true, help: 'One row per student per subject. If your school has only one CA, fill 1st CA and leave the other two empty. Choose the term the marks belong to, including a term before you joined Bloom Campus.', columns: [
    { key: 'admission_no', title: 'Admission number', required: true, also: ['admission no', 'adm no', 'reg no'], sample: '0001' },
    { key: 'subject', title: 'Subject', required: true, sample: 'Mathematics' },
    { key: 'ca', title: '1st CA', also: ['ca', 'test', 'test (ca)', 'ca1', 'ca 1', '1st ca', 'first ca', 'continuous assessment'], sample: '24' },
    { key: 'ca2', title: '2nd CA', also: ['ca2', 'ca 2', '2nd ca', 'second ca'], sample: '' },
    { key: 'ca3', title: '3rd CA', also: ['ca3', 'ca 3', '3rd ca', 'third ca'], sample: '' },
    { key: 'exam', title: 'Exam', also: ['examination'], sample: '58' },
  ] },
  summary: { title: 'Attendance and comments for a term', needsTerm: true, help: 'One row per student, for the report card of the term you choose.', columns: [
    { key: 'admission_no', title: 'Admission number', required: true, also: ['admission no', 'adm no', 'reg no'], sample: '0001' },
    { key: 'times_open', title: 'Times school opened', also: ['times opened', 'days open'], sample: '120' },
    { key: 'times_present', title: 'Times present', also: ['days present'], sample: '116' },
    { key: 'teacher_comment', title: 'Class teacher comment', also: ['teacher comment', "class teacher's comment"], sample: 'A hardworking pupil.' },
    { key: 'head_comment', title: 'Head comment', also: ["head's comment", 'principal comment'], sample: '' },
  ] },
  payments: { title: 'Fees already paid (opening balances)', needsTerm: true, help: 'One row per payment a student made before you joined. Add the term’s bills first. Each row gets a receipt.', columns: [
    { key: 'admission_no', title: 'Admission number', required: true, also: ['admission no', 'adm no', 'reg no'], sample: '0001' },
    { key: 'bill', title: 'Bill', required: true, also: ['fee', 'item'], sample: 'Tuition' },
    { key: 'amount', title: 'Amount paid', required: true, also: ['amount', 'paid'], sample: '80000' },
    { key: 'paid_on', title: 'Payment date', also: ['date'], sample: '2026-09-21' },
    { key: 'method', title: 'Paid by', also: ['method'], sample: 'Bank transfer' },
  ] },
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '')
export const same = (a: string, b: string) => norm(a) === norm(b)

function text(c: Cell): string {
  if (c === null || c === undefined) return ''
  if (c instanceof Date) return Number.isNaN(c.getTime()) ? '' : c.toISOString().slice(0, 10)
  return String(c).trim()
}

// Turns the sheet's rows into records keyed by our column names. The first non-empty row holds the headings.
export function readRows(type: string, grid: Cell[][]): { rows: Row[]; errors: string[] } {
  const sheet = SHEETS[type]
  const at = grid.findIndex((r) => r.some((c) => text(c) !== ''))
  if (!sheet || at < 0) return { rows: [], errors: ['The file is empty.'] }
  const head = grid[at].map((c) => norm(text(c)))
  const where = new Map<string, number>()
  for (const col of sheet.columns) {
    const i = head.findIndex((h) => h !== '' && [col.title, col.key, ...(col.also ?? [])].some((n) => norm(n) === h))
    if (i >= 0) where.set(col.key, i)
  }
  const missing = sheet.columns.filter((c) => c.required && !where.has(c.key)).map((c) => c.title)
  if (missing.length) return { rows: [], errors: [`The sheet has no column called ${missing.map((m) => `“${m}”`).join(', ')}. Download the template to see the headings.`] }
  const rows: Row[] = []
  grid.slice(at + 1).forEach((r, i) => {
    if (!r.some((c) => text(c) !== '')) return
    const row = { _line: String(at + i + 2) } as Row
    for (const col of sheet.columns) row[col.key] = where.has(col.key) ? text(r[where.get(col.key)!]) : ''
    rows.push(row)
  })
  if (!rows.length) return { rows, errors: ['The sheet has headings but no rows under them.'] }
  if (rows.length > 3000) return { rows: [], errors: ['The sheet has more than 3,000 rows. Split it into smaller files.'] }
  const errors: string[] = []
  for (const row of rows) for (const col of sheet.columns) if (col.required && !row[col.key]) errors.push(`Row ${row._line}: “${col.title}” is empty.`)
  return { rows, errors }
}

export function parseCsv(input: string): string[][] {
  const out: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const s = input.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (quoted) {
      if (ch === '"' && s[i + 1] === '"') { cell += '"'; i++ }
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++
      row.push(cell); out.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row) }
  return out
}

export function template(type: string): string {
  const cols = SHEETS[type]?.columns ?? []
  const q = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)
  return `${cols.map((c) => q(c.title)).join(',')}\r\n${cols.map((c) => q(c.sample)).join(',')}\r\n`
}

// Accepts 2016-05-14, 14/05/2016 and 14-05-2016. Returns '' when empty and null when it cannot be read.
export function toDate(v: string): string | null {
  if (!v) return ''
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (!m) { const d = v.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/); if (d) m = [v, d[3], d[2], d[1]] as unknown as RegExpMatchArray }
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(Date.UTC(y, mo - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d && y > 1900 ? date.toISOString().slice(0, 10) : null
}

// Excel drops the leading zero from phone numbers stored as numbers; this puts it back.
export const toPhone = (v: string) => (/^[789]\d{9}$/.test(v) ? `0${v}` : v)
export function toNumber(v: string): number | null {
  if (v === '') return null
  const n = Number(v.replace(/[₦,\s]/g, ''))
  return Number.isFinite(n) ? n : NaN
}
export const toGender = (v: string) => (/^m(ale)?$/i.test(v) ? 'Male' : /^f(emale)?$/i.test(v) ? 'Female' : null)
export const toResidence = (v: string) => (!v || /^day/i.test(v) ? 'day' : /^board/i.test(v) ? 'boarding' : null)
export const toLevel = (v: string) => (['nursery', 'primary', 'secondary'].find((l) => norm(v).startsWith(l)) ?? null)
export const toKind = (v: string) => (!v || /teach/i.test(v) ? 'teacher' : /acc|bursar/i.test(v) ? 'accountant' : /admin|princip|head|propriet/i.test(v) ? 'admin' : null)
export const toMethod = (v: string) => (!v || /cash/i.test(v) ? 'cash' : /pos/i.test(v) ? 'pos' : /transfer|bank|teller|deposit/i.test(v) ? 'bank_transfer' : null)
