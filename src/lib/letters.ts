// Letters and documents. A template is plain text: {{tags}} are replaced with real details when it is
// issued, **double stars** make bold, __double underscores__ underline, and a line starting "# " is a
// centred heading. Nothing in a template is ever treated as HTML.
export type Audience = 'staff' | 'student'
export type Template = { id: string; key: string | null; title: string; audience: Audience; body: string; edited: boolean; note?: string }

export const TAGS: Record<Audience, string[]> = {
  student: ['name', 'gender', 'dob', 'class', 'level', 'admno', 'guardian', 'resume', 'session', 'school', 'address', 'date', 'year', 'signer', 'signerTitle'],
  staff: ['name', 'position', 'section', 'salary', 'start', 'school', 'address', 'date', 'year', 'signer', 'signerTitle'],
}

export const STANDARD: { key: string; title: string; audience: Audience; forWhom: string; body: string }[] = [
  { key: 'admission', title: 'Admission letter', audience: 'student', forWhom: 'Students and pupils', body: `{{date}}

**Ref:** ADM/{{year}}/{{admno}}

The Parent/Guardian,
{{guardian}}

Dear {{guardian}},

# OFFER OF ADMISSION

We are pleased to inform you that **{{name}}** ({{gender}}, born {{dob}}) has been offered admission into **{{class}}** ({{level}}) at **{{school}}** for the {{session}} academic session.

**Admission number:** {{admno}}

Please note the following:
1. The school resumes on **{{resume}}**.
2. Pay the compulsory fees through the parent portal before resumption.
3. Bring two passport photographs, a birth certificate and the last school report.
4. The school is located at {{address}}.

We look forward to welcoming {{name}} to our school family.

Yours faithfully,


__________________
**{{signer}}**
{{signerTitle}}, {{school}}` },
  { key: 'conduct', title: 'Code of conduct for staff', audience: 'staff', forWhom: 'All staff', body: `# STAFF CODE OF CONDUCT

All staff of **{{school}}** agree to the following:

1. Be punctual and present for duty during school hours.
2. Dress neatly and professionally.
3. Treat pupils, parents and colleagues with respect. Corporal punishment, bullying and harassment are not allowed.
4. Protect children. Report any safeguarding concern to the head teacher or principal at once.
5. Keep pupil, parent and staff information confidential.
6. Mark, record and submit scores, notes and attendance on time and honestly.
7. Do not use phones or social media during lessons, or take gifts or payments from parents.
8. Look after school property and report damage or loss.

I, **{{name}}** ({{position}}, {{section}}), have read and agree to follow this code of conduct.


Signature: __________________    Date: __________` },
  { key: 'appointment', title: 'Appointment letter for staff', audience: 'staff', forWhom: 'New staff', body: `{{date}}

Dear {{name}},

# LETTER OF APPOINTMENT

We are pleased to offer you the position of **{{position}}** ({{section}}) at **{{school}}**, starting on **{{start}}**.

Your salary will be **{{salary}}**, paid into the account you give the school.

This appointment is subject to the school's conditions of service and staff code of conduct, copies of which are given to you with this letter. The first three months are a probation period.

Please sign and return a copy of this letter to show that you accept.

Yours faithfully,


__________________
**{{signer}}**
{{signerTitle}}, {{school}}


I, **{{name}}**, accept this appointment.

Signature: __________________    Date: __________` },
  { key: 'conditions', title: 'Conditions of service for staff', audience: 'staff', forWhom: 'All staff', body: `# CONDITIONS OF SERVICE

These conditions apply to **{{name}}**, {{position}} ({{section}}), at **{{school}}**.

1. **Hours of work.** Staff are on duty on every school day from the time set by the school until the close of school, and at school events when asked.
2. **Salary.** Salary is paid monthly into the staff member's bank account.
3. **Leave.** Staff take their leave during school holidays. Sick leave needs a note to the head teacher or principal, and a medical report after three days.
4. **Notice.** Either side may end the appointment by giving one month's notice in writing, or one month's salary in place of notice.
5. **Conduct.** Staff follow the staff code of conduct. Serious misconduct may lead to dismissal without notice.
6. **School property.** Anything belonging to the school is returned when the appointment ends.


Signature: __________________    Date: __________` },
]

// Replaces each {{tag}} with its value. A tag with no value is left as a visible blank to fill in by hand.
export function fill(body: string, values: Record<string, string>): string {
  return body.replace(/\{\{\s*letterhead\s*\}\}\n?/g, '').replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (_m, tag: string) => (values[tag]?.trim() ? values[tag].trim() : '__________'))
}

// Breaks one line into plain, bold and underlined pieces, so it can be drawn without any HTML.
export type Piece = { text: string; bold?: boolean; underline?: boolean }
export function pieces(line: string): Piece[] {
  const out: Piece[] = []
  // Underline needs words between the marks, so a signature line of underscores stays a line.
  const pattern = /\*\*(.+?)\*\*|(?<!_)__(?![_\s])(.+?)(?<![_\s])__(?!_)/g
  let at = 0
  for (let m = pattern.exec(line); m; m = pattern.exec(line)) {
    if (m.index > at) out.push({ text: line.slice(at, m.index) })
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], underline: true })
    at = m.index + m[0].length
  }
  if (at < line.length) out.push({ text: line.slice(at) })
  return out
}

// The standard documents with the school's own edits laid over them, then the school's own documents.
export function templatesFor(rows: { id: string; key: string | null; title: string; audience: string; body: string }[]): Template[] {
  const byKey = new Map(rows.filter((r) => r.key).map((r) => [r.key as string, r]))
  const standard: Template[] = STANDARD.map((s) => { const mine = byKey.get(s.key); return { id: s.key, key: s.key, title: mine?.title ?? s.title, audience: s.audience, body: mine?.body ?? s.body, edited: !!mine, note: s.forWhom } })
  const own: Template[] = rows.filter((r) => !r.key).map((r) => ({ id: r.id, key: null, title: r.title, audience: r.audience === 'student' ? 'student' : 'staff', body: r.body, edited: true }))
  return [...standard, ...own]
}
