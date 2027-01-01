'use server'

import { readSheet } from 'read-excel-file/node'
import { getSchool } from '@/lib/school'
import { termFees } from '@/lib/fees-data'
import { ledger } from '@/lib/fees'
import { pickScheme, type Scheme } from '@/lib/grading'
import { readBank } from '@/lib/bank'
import { parseCsv, readRows, same, SHEETS, toDate, toGender, toKind, toLevel, toMethod, toNumber, toPhone, toResidence, type Cell, type Row } from '@/lib/onboarding'

export type ImportState = { ok?: string; errors?: string[] } | null
type Ctx = Awaited<ReturnType<typeof getSchool>>
const fail = (errors: string[]): ImportState => ({ errors: errors.length > 40 ? [...errors.slice(0, 40), `…and ${errors.length - 40} more. Nothing was saved.`] : [...errors, 'Nothing was saved. Correct the sheet and upload it again.'] })
const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '')
const chunks = <T,>(items: T[], size = 500) => Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size))

export async function importSheet(_prev: ImportState, fd: FormData): Promise<ImportState> {
  const type = String(fd.get('type') ?? '')
  const ctx = await getSchool(String(fd.get('slug') ?? ''))
  if (!SHEETS[type]) return { errors: ['Choose what you are bringing in.'] }
  if (type === 'payments' ? !ctx.canFinance : !ctx.canManage) return { errors: ['You do not have permission to bring in this kind of record.'] }
  const file = fd.get('file')
  if (!(file instanceof File) || !file.size) return { errors: ['Choose an Excel (.xlsx) or CSV file.'] }
  if (file.size > 5 * 1024 * 1024) return { errors: ['The file is larger than 5 MB. Split it into smaller files.'] }
  let grid: Cell[][]
  try {
    grid = /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : ((await readSheet(Buffer.from(await file.arrayBuffer()))) as Cell[][])
  } catch {
    return { errors: ['That file could not be read. Save it as Excel (.xlsx) or CSV and try again. Old .xls files are not supported.'] }
  }
  const { rows, errors } = readRows(type, grid)
  if (errors.length) return fail(errors)
  const termId = String(fd.get('term_id') ?? '')
  try {
    if (type === 'classes') return await classes(ctx, rows)
    if (type === 'subjects') return await subjects(ctx, rows)
    if (type === 'staff') return await staff(ctx, rows)
    if (type === 'students') return await students(ctx, rows)
    if (type === 'scores') return await scores(ctx, rows, termId)
    if (type === 'summary') return await summary(ctx, rows, termId)
    return await payments(ctx, rows, termId)
  } catch {
    return { errors: ['Something went wrong while saving. Some rows may have been saved: check the lists before uploading again.'] }
  }
}

async function classes({ supabase, school }: Ctx, rows: Row[]): Promise<ImportState> {
  const { data: have } = await supabase.from('classrooms').select('name').eq('school_id', school.id)
  const seen = new Set((have ?? []).map((r) => key(r.name)))
  const errors: string[] = []
  const fresh: Record<string, unknown>[] = []
  let skipped = 0
  for (const r of rows) {
    const level = toLevel(r.level)
    if (!level) errors.push(`Row ${r._line}: level “${r.level}” must be Nursery, Primary or Secondary.`)
    else if (!school.levels.includes(level)) errors.push(`Row ${r._line}: this school is not set up for ${level}. Ask Bloom Campus to add the level.`)
    else if (seen.has(key(r.name))) skipped++
    else { seen.add(key(r.name)); fresh.push({ school_id: school.id, name: r.name, level, stream: r.stream || null, sort_order: (have?.length ?? 0) + fresh.length + 1 }) }
  }
  if (errors.length) return fail(errors)
  if (fresh.length) { const { error } = await supabase.from('classrooms').insert(fresh); if (error) return fail(['The classrooms could not be saved.']) }
  return { ok: `${fresh.length} classroom(s) added.${skipped ? ` ${skipped} were already there and were left alone.` : ''}` }
}

async function subjects({ supabase, school }: Ctx, rows: Row[]): Promise<ImportState> {
  const [{ data: have }, { data: rooms }, { data: links }] = await Promise.all([
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id),
    supabase.from('class_subjects').select('classroom_id, subject_id').eq('school_id', school.id),
  ])
  const errors: string[] = []
  const wanted = new Map<string, { name: string; rooms: string[] }>()
  for (const r of rows) {
    const list = !r.classes ? [] : same(r.classes, 'all') ? (rooms ?? []).map((x) => x.id) : r.classes.split(/[,;]+/).map((n) => n.trim()).filter(Boolean).map((n) => {
      const hit = (rooms ?? []).find((x) => same(x.name, n))
      if (!hit) errors.push(`Row ${r._line}: there is no class called “${n}”. Add the classrooms first.`)
      return hit?.id ?? ''
    }).filter(Boolean)
    const old = wanted.get(key(r.name))
    wanted.set(key(r.name), { name: old?.name ?? r.name, rooms: [...new Set([...(old?.rooms ?? []), ...list])] })
  }
  if (errors.length) return fail(errors)
  const id = new Map((have ?? []).map((s) => [key(s.name), s.id as string]))
  const fresh = [...wanted.entries()].filter(([k]) => !id.has(k)).map(([, v]) => ({ school_id: school.id, name: v.name }))
  if (fresh.length) {
    const { data, error } = await supabase.from('subjects').insert(fresh).select('id, name')
    if (error) return fail(['The subjects could not be saved.'])
    for (const s of data ?? []) id.set(key(s.name), s.id)
  }
  const linked = new Set((links ?? []).map((l) => `${l.classroom_id}:${l.subject_id}`))
  const newLinks = [...wanted.entries()].flatMap(([k, v]) => v.rooms.filter((room) => !linked.has(`${room}:${id.get(k)}`)).map((room) => ({ school_id: school.id, classroom_id: room, subject_id: id.get(k)! })))
  if (newLinks.length) { const { error } = await supabase.from('class_subjects').insert(newLinks); if (error) return fail(['The subjects were added, but could not be linked to their classes.']) }
  return { ok: `${fresh.length} subject(s) added and ${newLinks.length} class link(s) made.${wanted.size - fresh.length ? ` ${wanted.size - fresh.length} subject(s) were already there.` : ''}` }
}

async function staff({ supabase, school, canFinance }: Ctx, rows: Row[]): Promise<ImportState> {
  const errors: string[] = []
  const list = rows.map((r) => {
    const kind = toKind(r.kind)
    const salary = toNumber(r.salary)
    // Excel drops leading zeros from account numbers stored as numbers; a 10-digit number is restored.
    const account = readBank((k) => (k === 'account_number' && /^\d{1,9}$/.test(r[k]) ? r[k].padStart(10, '0') : r[k] ?? ''))
    if (!kind) errors.push(`Row ${r._line}: type “${r.kind}” must be Teacher, Accountant or Admin.`)
    if (salary !== null && !(salary >= 0)) errors.push(`Row ${r._line}: salary “${r.salary}” is not a number.`)
    if (account.error) errors.push(`Row ${r._line}: ${account.error}`)
    return { salary, bank: account.bank, row: { school_id: school.id, title: r.title.replace(/\.$/, '') || null, first_name: r.first_name, surname: r.surname, position: r.position || (kind === 'accountant' ? 'Accountant' : kind === 'admin' ? 'Admin' : 'Teacher'), kind, phone: toPhone(r.phone) || null, email: r.email.toLowerCase() || null, address: r.address || null } }
  })
  if (errors.length) return fail(errors)
  const { data, error } = await supabase.from('staff').insert(list.map((x) => x.row)).select('id')
  if (error || !data) return fail(['The staff could not be saved. Only the school’s management can add staff.'])
  const pay = list.map((x, i) => ({ ...x, id: data[i]?.id })).filter((x) => (x.salary || x.bank) && x.id && canFinance).map((x) => ({ staff_id: x.id, school_id: school.id, salary: x.salary ?? 0, ...(x.bank ?? {}) }))
  const paid = pay.length ? await supabase.from('staff_pay').insert(pay) : { error: null }
  return { ok: `${data.length} staff added.${paid.error ? ' Their salaries and bank accounts could not be saved.' : pay.length ? ` Salary or bank details saved for ${pay.length}.` : ''} Give each person a sign-in from their staff page.` }
}

async function students({ supabase, school }: Ctx, rows: Row[]): Promise<ImportState> {
  const [{ data: rooms }, { data: have }, { data: parents }] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('school_id', school.id),
    supabase.from('students').select('admission_no').eq('school_id', school.id),
    supabase.from('parents').select('id, name, phone').eq('school_id', school.id),
  ])
  const taken = new Set((have ?? []).map((s) => key(s.admission_no)))
  const inFile = new Set<string>()
  const errors: string[] = []
  const parentId = new Map<string, string>()
  for (const p of parents ?? []) { if (p.phone) parentId.set(`p:${key(toPhone(p.phone))}`, p.id); parentId.set(`n:${key(p.name)}`, p.id) }
  const newParents = new Map<string, { name: string; phone: string | null }>()
  const list = rows.map((r) => {
    const room = (rooms ?? []).find((x) => same(x.name, r.class))
    const gender = toGender(r.gender)
    const dob = toDate(r.date_of_birth)
    const residence = school.boarding_mode === 'boarding' && !r.residence ? 'boarding' : toResidence(r.residence)
    const phone = toPhone(r.parent_phone)
    const k = key(r.admission_no)
    if (!room) errors.push(`Row ${r._line}: there is no class called “${r.class}”. Add the classrooms first.`)
    if (!gender) errors.push(`Row ${r._line}: gender “${r.gender}” must be Male or Female.`)
    if (dob === null) errors.push(`Row ${r._line}: date of birth “${r.date_of_birth}” could not be read. Use a date like 2016-05-14 or 14/05/2016.`)
    if (!residence) errors.push(`Row ${r._line}: “${r.residence}” must be Day or Boarding.`)
    else if (residence === 'boarding' && school.boarding_mode === 'day') errors.push(`Row ${r._line}: this school is a day school, so a student cannot be a boarder.`)
    else if (residence === 'day' && school.boarding_mode === 'boarding') errors.push(`Row ${r._line}: this school is a boarding school, so a student cannot be a day student.`)
    if (taken.has(k)) errors.push(`Row ${r._line}: admission number ${r.admission_no} is already used by a student in this school.`)
    else if (inFile.has(k)) errors.push(`Row ${r._line}: admission number ${r.admission_no} appears more than once in the sheet.`)
    inFile.add(k)
    // A parent is the same person when the phone matches; without a phone, when the name matches.
    const pk = phone ? `p:${key(phone)}` : `n:${key(r.parent_name)}`
    if (!parentId.has(pk) && !newParents.has(pk)) newParents.set(pk, { name: r.parent_name, phone: phone || null })
    return { pk, row: { school_id: school.id, admission_no: r.admission_no, surname: r.surname, first_name: r.first_name, other_name: r.other_name || null, gender, date_of_birth: dob || null, classroom_id: room?.id, residence, address: r.address || null } }
  })
  if (errors.length) return fail(errors)
  if (newParents.size) {
    const entries = [...newParents.entries()]
    const { data, error } = await supabase.from('parents').insert(entries.map(([, p]) => ({ school_id: school.id, ...p }))).select('id')
    if (error || !data) return fail(['The parents could not be saved, so no students were added.'])
    entries.forEach(([pk], i) => parentId.set(pk, data[i].id))
  }
  let done = 0
  for (const part of chunks(list)) {
    const { error } = await supabase.from('students').insert(part.map((x) => ({ ...x.row, parent_id: parentId.get(x.pk) })))
    if (error) return { errors: [`${done} student(s) were saved, then saving stopped. Check the Students list, remove the saved rows from your sheet and upload the rest.`] }
    done += part.length
  }
  return { ok: `${done} student(s) added and ${newParents.size} new parent(s) created. Set each student’s portal password from their Edit page.` }
}

async function termOf({ supabase, school }: Ctx, termId: string) {
  const { data } = await supabase.from('terms').select('id, session_year, term_no, results_released').eq('school_id', school.id).eq('id', termId).maybeSingle()
  return data
}

async function scores(ctx: Ctx, rows: Row[], termId: string): Promise<ImportState> {
  const { supabase, school } = ctx
  const term = await termOf(ctx, termId)
  if (!term) return { errors: ['Choose the term these scores belong to. Add the term first if it is not in the list.'] }
  if (term.results_released) return { errors: ['Results for that term are published. Withdraw them on the Report Cards page before bringing in scores.'] }
  const [{ data: pupils }, { data: subs }, { data: links }, { data: schemes }] = await Promise.all([
    supabase.from('students').select('id, admission_no, classroom_id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('class_subjects').select('id, classroom_id, subject_id').eq('school_id', school.id),
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', school.id),
  ])
  const pupil = new Map((pupils ?? []).map((s) => [key(s.admission_no), s]))
  const errors: string[] = []
  const seen = new Set<string>()
  const list = rows.map((r) => {
    const s = pupil.get(key(r.admission_no))
    const sub = (subs ?? []).find((x) => same(x.name, r.subject))
    const ca = toNumber(r.ca)
    const ca2 = toNumber(r.ca2)
    const ca3 = toNumber(r.ca3)
    const exam = toNumber(r.exam)
    if (!s) errors.push(`Row ${r._line}: no student has admission number ${r.admission_no}.`)
    if (!sub) errors.push(`Row ${r._line}: there is no subject called “${r.subject}”. Add the subjects first.`)
    if (s && sub) {
      const scheme = pickScheme((schemes ?? []) as Scheme[], s.classroom_id, sub.id, term.session_year)
      for (const [value, raw, max, nth] of [[ca, r.ca, scheme.ca1_max, '1st'], [ca2, r.ca2, scheme.ca2_max, '2nd'], [ca3, r.ca3, scheme.ca3_max, '3rd']] as [number | null, string, number, string][]) {
        if (value === null) continue
        if (!(Number(max) > 0)) errors.push(`Row ${r._line}: there is a ${nth} CA mark, but this class’s grading has no ${nth} CA. Set it under Academics, then Grading System, and upload again.`)
        else if (!(value >= 0 && value <= Number(max))) errors.push(`Row ${r._line}: ${nth} CA mark “${raw}” must be from 0 to ${Number(max)}.`)
      }
      if (exam !== null && !(exam >= 0 && exam <= Number(scheme.exam_max))) errors.push(`Row ${r._line}: exam mark “${r.exam}” must be from 0 to ${Number(scheme.exam_max)}.`)
      if (ca === null && ca2 === null && ca3 === null && exam === null) errors.push(`Row ${r._line}: there is no test or exam mark.`)
      if (seen.has(`${s.id}:${sub.id}`)) errors.push(`Row ${r._line}: ${r.admission_no} has ${r.subject} more than once in the sheet.`)
      seen.add(`${s.id}:${sub.id}`)
    }
    return { s, sub, ca, ca2, ca3, exam }
  })
  if (errors.length) return fail(errors)
  // A subject not yet taught in the student's class is added to that class.
  const linkId = new Map((links ?? []).map((l) => [`${l.classroom_id}:${l.subject_id}`, l.id as string]))
  const need = [...new Set(list.map((x) => `${x.s!.classroom_id}:${x.sub!.id}`))].filter((k) => !linkId.has(k))
  if (need.length) {
    const { data, error } = await supabase.from('class_subjects').insert(need.map((k) => ({ school_id: school.id, classroom_id: k.split(':')[0], subject_id: k.split(':')[1] }))).select('id, classroom_id, subject_id')
    if (error) return fail(['The subjects could not be linked to their classes.'])
    for (const l of data ?? []) linkId.set(`${l.classroom_id}:${l.subject_id}`, l.id)
  }
  let done = 0
  for (const part of chunks(list)) {
    const { error } = await supabase.from('scores').upsert(part.map((x) => ({ school_id: school.id, term_id: term.id, student_id: x.s!.id, class_subject_id: linkId.get(`${x.s!.classroom_id}:${x.sub!.id}`), ca: x.ca, ca2: x.ca2, ca3: x.ca3, exam: x.exam, updated_at: new Date().toISOString() })), { onConflict: 'term_id,student_id,class_subject_id' })
    if (error) return { errors: [`${done} score(s) were saved, then saving stopped. Scores that were already submitted cannot be replaced until they are reopened.`] }
    done += part.length
  }
  return { ok: `${done} score(s) saved.${need.length ? ` ${need.length} subject(s) were added to classes that did not have them.` : ''} Open Report Cards and pick the term to see the results.` }
}

async function summary(ctx: Ctx, rows: Row[], termId: string): Promise<ImportState> {
  const { supabase, school, canManage } = ctx
  const term = await termOf(ctx, termId)
  if (!term) return { errors: ['Choose the term these belong to.'] }
  const { data: pupils } = await supabase.from('students').select('id, admission_no, classroom_id').eq('school_id', school.id)
  const pupil = new Map((pupils ?? []).map((s) => [key(s.admission_no), s]))
  const errors: string[] = []
  const list = rows.map((r) => {
    const s = pupil.get(key(r.admission_no))
    const open = toNumber(r.times_open)
    const present = toNumber(r.times_present)
    if (!s) errors.push(`Row ${r._line}: no student has admission number ${r.admission_no}.`)
    if ((open !== null && !(open >= 0)) || (present !== null && !(present >= 0))) errors.push(`Row ${r._line}: attendance must be whole numbers.`)
    else if (open !== null && present !== null && present > open) errors.push(`Row ${r._line}: times present is more than the times the school opened.`)
    const row: Record<string, unknown> = { school_id: school.id, term_id: term.id, student_id: s?.id, classroom_id: s?.classroom_id, times_open: open === null ? null : Math.floor(open), times_present: present === null ? null : Math.floor(present), teacher_comment: r.teacher_comment || null }
    if (canManage && r.head_comment) row.head_comment = r.head_comment
    return row
  })
  if (errors.length) return fail(errors)
  const { error } = await supabase.from('report_cards').upsert(list, { onConflict: 'term_id,student_id' })
  return error ? fail(['The attendance and comments could not be saved.']) : { ok: `Attendance and comments saved for ${list.length} student(s).` }
}

async function payments(ctx: Ctx, rows: Row[], termId: string): Promise<ImportState> {
  const { supabase, school } = ctx
  const term = await termOf(ctx, termId)
  if (!term) return { errors: ['Choose the term these payments belong to.'] }
  const { students: pupils, bills, paid } = await termFees(supabase, school.id, term.id)
  if (!bills.length) return { errors: ['That term has no bills yet. Add the term’s bills under Bills & Fees first.'] }
  const pupil = new Map(pupils.map((s) => [key(s.admission_no), s]))
  const errors: string[] = []
  const list = rows.map((r) => {
    const s = pupil.get(key(r.admission_no))
    const amount = toNumber(r.amount)
    const day = toDate(r.paid_on)
    const method = toMethod(r.method)
    if (!s) { errors.push(`Row ${r._line}: no active student has admission number ${r.admission_no}.`); return null }
    if (!(amount !== null && amount > 0)) { errors.push(`Row ${r._line}: amount “${r.amount}” must be a number above 0.`); return null }
    if (day === null) errors.push(`Row ${r._line}: payment date “${r.paid_on}” could not be read.`)
    if (!method) errors.push(`Row ${r._line}: “${r.method}” must be Cash, POS or Bank transfer.`)
    const line = ledger(s, bills, paid).lines.find((l) => same(l.bill.name, r.bill))
    if (!line) { errors.push(`Row ${r._line}: ${r.admission_no} has no bill called “${r.bill}” in that term.`); return null }
    if (amount > line.left) { errors.push(`Row ${r._line}: ₦${amount.toLocaleString('en-NG')} is more than is left to pay on ${line.bill.name} (₦${line.left.toLocaleString('en-NG')}).`); return null }
    // Count this row straight away, so two rows for the same bill cannot add up to more than the bill.
    paid.set(`${s.id}:${line.bill.id}`, (paid.get(`${s.id}:${line.bill.id}`) ?? 0) + amount)
    return { student_id: s.id, amount, method: method ?? 'cash', paid_at: day ? `${day}T12:00:00Z` : new Date().toISOString(), allocations: [{ bill_id: line.bill.id, amount }] }
  })
  if (errors.length) return fail(errors)
  const { data, error } = await supabase.rpc('import_payments', { p_school: school.id, p_rows: list })
  if (error) return fail(['The payments could not be saved. Only the school admin or accountant can bring in payments.'])
  return { ok: `${data} payment(s) brought in, each with a receipt. Check Fees Status for the new balances.` }
}
