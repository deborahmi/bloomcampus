import { classScope } from '@/lib/class-teacher'
import { NextResponse, type NextRequest } from 'next/server'
import { getSchool } from '@/lib/school'
import { termFees } from '@/lib/fees-data'
import { ledger, RULES, rulesOf } from '@/lib/fees'
import { classResults } from '@/lib/report'
import { cap, termName } from '@/lib/plans'
import { excel } from '@/lib/xlsx'
import { PERIOD, SECTION, isMonth, payLines, type PayLine } from '@/lib/payroll'

type Cell = string | number | null | undefined
const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }
const STATUS: Record<string, string> = { success: 'Success', pending_review: 'Waiting', rejected: 'Rejected', voided: 'Cancelled' }

// "Export to Excel" for the list screens. Each export follows the same access rules as its screen.
export async function GET(request: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const q = request.nextUrl.searchParams
  const what = q.get('what') ?? ''
  const { supabase, school, canManage, canFinance, roles, isOwner } = await getSchool(slug)
  const staffOnly = isOwner || roles.some((r) => r !== 'student')
  const no = () => new NextResponse('You do not have access to this export.', { status: 403 })
  const [{ data: rooms }, { data: terms }] = await Promise.all([
    supabase.from('classrooms').select('id, name, level, stream').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false }),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const term = terms?.find((t) => t.id === q.get('term')) ?? terms?.find((t) => t.is_current) ?? terms?.[0]
  const classId = q.get('class') || undefined
  let name = what
  let head: string[] = []
  let rows: Cell[][] = []

  const both = school.boarding_mode === 'both'
  if (what === 'students') {
    if (!staffOnly) return no()
    let query = supabase.from('students').select('admission_no, surname, first_name, other_name, gender, date_of_birth, classroom_id, residence, status, address, parents ( name, phone )').eq('school_id', school.id).order('surname').order('first_name')
    const scope = await classScope(slug)
    if (!scope.all) {
      if (!scope.rooms.length) return no()
      query = query.in('classroom_id', scope.rooms)
    }
    if (classId) query = query.eq('classroom_id', classId)
    const { data } = await query
    head = ['Admission number', 'Surname', 'First name', 'Other name', 'Gender', 'Date of birth', 'Class', 'Level', 'Stream', 'Status', ...(both ? ['Day or boarding'] : []), 'Address', 'Parent name', 'Parent phone']
    rows = (data ?? []).map((s) => {
      const r = room.get(s.classroom_id)
      const p = s.parents as unknown as { name: string; phone: string | null } | null
      return [s.admission_no, s.surname, s.first_name, s.other_name, s.gender, s.date_of_birth, r?.name, r ? cap(r.level) : '', r?.stream, cap(s.status), ...(both ? [cap(s.residence)] : []), s.address, p?.name, p?.phone]
    })
  } else if (what === 'parents') {
    if (!staffOnly) return no()
    const [{ data: parents }, { data: kids }] = await Promise.all([
      supabase.from('parents').select('id, name, phone, email').eq('school_id', school.id).order('name'),
      supabase.from('students').select('parent_id, first_name, surname, classroom_id').eq('school_id', school.id),
    ])
    head = ['Name', 'Phone', 'Email', 'Children (class)']
    rows = (parents ?? []).map((p) => [p.name, p.phone, p.email, (kids ?? []).filter((k) => k.parent_id === p.id).map((k) => `${k.first_name} ${k.surname} (${room.get(k.classroom_id)?.name ?? '—'})`).join('; ')])
  } else if (what === 'staff') {
    if (!canManage) return no()
    const kind = ['teacher', 'accountant', 'admin'].includes(q.get('kind') ?? '') ? q.get('kind')! : 'teacher'
    const { data } = await supabase.from('staff').select('title, first_name, surname, position, section, phone, email, address, status').eq('school_id', school.id).eq('kind', kind).order('surname')
    name = { teacher: 'teachers', accountant: 'accountants', admin: 'admins' }[kind]!
    head = ['Title', 'First name', 'Surname', 'Role', 'Section', 'Phone', 'Email', 'Address', 'Status']
    rows = (data ?? []).map((s) => [s.title, s.first_name, s.surname, s.position, s.section === 'all' ? 'Whole school' : s.section === 'secondary' ? 'Secondary' : 'Nursery & Primary', s.phone, s.email, s.address, cap(s.status)])
  } else if (what === 'feestat' || what === 'fees') {
    if (what === 'feestat' ? !(canFinance || canManage) : !staffOnly) return no()
    if (!term) return new NextResponse('Add a term first.', { status: 400 })
    const [{ students, bills, paid }, { data: prof }] = await Promise.all([termFees(supabase, school.id, term.id, classId), supabase.from('schools').select('profile').eq('id', school.id).single()])
    const rules = rulesOf(prof?.profile)
    name = what === 'feestat' ? `fees-status-${termName(term)}` : `fees-clearance-${termName(term)}`
    head = ['Admission number', 'Student', 'Class', ...(both ? ['Day or boarding'] : []), 'Compulsory billed', 'Compulsory paid', 'Balance', 'Paid %', ...(what === 'fees' ? RULES.map(([, n]) => n) : ['Status'])]
    rows = students.map((s) => {
      const b = ledger(s, bills, paid)
      return [s.admission_no, `${s.first_name} ${s.surname}`, room.get(s.classroom_id)?.name, ...(both ? [cap(s.residence)] : []), b.compDue, b.compPaid, b.balance, b.pct, ...(what === 'fees' ? RULES.map(([k]) => (b.pct >= rules[k] ? 'Open' : 'Locked')) : [b.balance > 0 ? 'Defaulter' : 'Fully paid'])]
    })
  } else if (what === 'paylog') {
    if (!(canFinance || canManage)) return no()
    const [{ data: payments }, { data: students }] = await Promise.all([
      supabase.from('payments').select('amount, method, status, reference, paid_at, student_id, receipts ( number )').eq('school_id', school.id).order('paid_at', { ascending: false }).limit(5000),
      supabase.from('students').select('id, surname, first_name, admission_no, classroom_id').eq('school_id', school.id),
    ])
    const student = new Map((students ?? []).map((s) => [s.id, s]))
    name = 'payment-log'
    head = ['Time', 'Receipt', 'Admission number', 'Student', 'Class', 'Method', 'Amount', 'Status', 'Reference']
    rows = (payments ?? []).map((p) => {
      const s = student.get(p.student_id)
      const receipt = p.receipts as unknown as { number: string }[] | { number: string } | null
      return [p.paid_at.slice(0, 16).replace('T', ' '), Array.isArray(receipt) ? receipt[0]?.number : receipt?.number, s?.admission_no, s ? `${s.first_name} ${s.surname}` : '', s ? room.get(s.classroom_id)?.name : '', METHOD[p.method] ?? p.method, Number(p.amount), STATUS[p.status] ?? p.status, p.reference]
    })
  } else if (what === 'broad') {
    if (!staffOnly) return no()
    const r = room.get(classId ?? '') ?? rooms?.[0]
    if (!term || !r) return new NextResponse('Add a term and a classroom first.', { status: 400 })
    const { results, ranked } = await classResults(supabase, school.id, r.id, term)
    const subjects = results[0]?.lines.map((l) => l.subject) ?? []
    name = `broadsheet-${r.name}-${termName(term)}`
    head = ['Admission number', 'Student', ...subjects, 'Total', 'Average', 'Position']
    rows = results.map((x) => [x.admission_no, x.name, ...x.lines.map((l) => l.total), x.lines.reduce((n, l) => n + (l.total ?? 0), 0), x.average, x.position ? `${x.position} of ${ranked}` : ''])
  } else if (what === 'adm') {
    if (!canManage) return no()
    const { data } = await supabase.from('applications').select('name, kind, wanted, gender, date_of_birth, guardian_name, phone, email, note, status, created_at').eq('school_id', school.id).order('created_at', { ascending: false })
    name = 'applications'
    head = ['Name', 'Type', 'Class or position', 'Gender', 'Date of birth', 'Parent or guardian', 'Phone', 'Email', 'Note', 'Status', 'Received']
    rows = (data ?? []).map((a) => [a.name, a.kind === 'student' ? 'Student' : 'Staff', a.wanted, a.gender, a.date_of_birth, a.guardian_name, a.phone, a.email, a.note, cap(a.status), a.created_at.slice(0, 10)])
  } else if (what === 'expenses') {
    if (!canFinance) return no()
    const { data } = await supabase.from('expenses').select('item, category, amount, spent_on').eq('school_id', school.id).order('spent_on', { ascending: false })
    head = ['Item', 'Category', 'Amount', 'Date']
    rows = (data ?? []).map((e) => [e.item, e.category, Number(e.amount), e.spent_on])
  } else if (what === 'payroll') {
    if (!canFinance) return no()
    const month = q.get('month') ?? ''
    if (!isMonth(month)) return new NextResponse('Choose the payroll month.', { status: 400 })
    const { data: run } = await supabase.from('payroll_runs').select('status, lines').eq('school_id', school.id).eq('month', month).maybeSingle()
    let lines = (run?.lines ?? []) as PayLine[]
    if (!run || run.status === 'draft') {
      const [{ data: staff }, { data: pay }] = await Promise.all([
        supabase.from('staff').select('id, title, surname, first_name, position, section').eq('school_id', school.id).eq('status', 'active').order('surname'),
        supabase.from('staff_pay').select('staff_id, salary, pay_period, tax_id, bank_name, account_number, account_name').eq('school_id', school.id),
      ])
      lines = payLines(staff ?? [], pay ?? [])
    }
    name = `payroll-${month}`
    head = ['Name', 'Position', 'Section', 'Salary', 'Paid every', 'Monthly', 'TAX ID', 'Salary account']
    rows = lines.map((l) => [l.name, l.position, SECTION[l.section] ?? l.section, l.salary, PERIOD[l.pay_period] ?? l.pay_period, l.monthly, l.tax_id, l.account])
  } else {
    return new NextResponse('Unknown export.', { status: 404 })
  }
  const file = await excel(head, rows)
  const safe = `${school.slug}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return new NextResponse(new Uint8Array(file), {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${safe}.xlsx"`, 'Cache-Control': 'no-store' },
  })
}
