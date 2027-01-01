// Fee arithmetic, kept free of any database code so it can be tested on its own.
export type Bill = { id: string; term_id: string; name: string; classroom_id: string | null; applies_to: string; amount: number; amount_boarding: number | null; compulsory: boolean; is_hostel?: boolean; due_on: string | null; account_id?: string | null; student_id?: string | null }
export type Pupil = { id: string; classroom_id: string; residence: string }
export type FeeLine = { bill: Bill; due: number; paid: number; left: number }

// What this student owes on this bill, or null when the bill is not theirs.
export function amountFor(bill: Bill, pupil: Pupil): number | null {
  // A bill made for one student (a damage charge, say) is nobody else's, whatever class they are in.
  if (bill.student_id) return bill.student_id === pupil.id ? Number(bill.amount) : null
  if (bill.classroom_id && bill.classroom_id !== pupil.classroom_id) return null
  if (bill.applies_to !== 'all' && bill.applies_to !== pupil.residence) return null
  return Number(pupil.residence === 'boarding' && bill.amount_boarding !== null ? bill.amount_boarding : bill.amount)
}

export function ledger(pupil: Pupil, bills: Bill[], paid: Map<string, number>) {
  const lines: FeeLine[] = []
  for (const bill of bills) {
    const due = amountFor(bill, pupil)
    if (due === null) continue
    const got = Math.min(due, paid.get(`${pupil.id}:${bill.id}`) ?? 0)
    lines.push({ bill, due, paid: got, left: due - got })
  }
  const sum = (rows: FeeLine[], k: 'due' | 'paid' | 'left') => rows.reduce((n, l) => n + l[k], 0)
  const must = lines.filter((l) => l.bill.compulsory)
  const compDue = sum(must, 'due')
  const compPaid = sum(must, 'paid')
  // With nothing compulsory to pay, a student counts as fully paid.
  return { lines, compDue, compPaid, pct: compDue > 0 ? Math.floor((compPaid / compDue) * 100) : 100, balance: compDue - compPaid, due: sum(lines, 'due'), paid: sum(lines, 'paid'), left: sum(lines, 'left') }
}

// Shares a payment across what is still owed: compulsory bills first, then the earliest due date.
export function autoAllocate(lines: FeeLine[], amount: number): { bill_id: string; amount: number }[] | null {
  const open = lines.filter((l) => l.left > 0).sort((a, b) => Number(b.bill.compulsory) - Number(a.bill.compulsory) || (a.bill.due_on ?? '9999').localeCompare(b.bill.due_on ?? '9999'))
  let rest = Math.round(amount * 100) / 100
  const out: { bill_id: string; amount: number }[] = []
  for (const l of open) {
    if (rest <= 0) break
    const take = Math.min(l.left, rest)
    out.push({ bill_id: l.bill.id, amount: take })
    rest = Math.round((rest - take) * 100) / 100
  }
  return rest > 0 ? null : out
}

export const RULES: [string, string, number][] = [
  ['results', 'Result / report card viewing', 100], ['exam', 'Exam hall clearance', 75], ['cbt', 'CBT online tests', 50],
  ['notes', 'Lesson notes', 25], ['homework', 'Homework', 25], ['exeat', 'Exeat pass (boarders)', 50],
]
export function rulesOf(profile: unknown): Record<string, number> {
  const saved = ((profile ?? {}) as { rules?: Record<string, unknown> }).rules ?? {}
  return Object.fromEntries(RULES.map(([key, , byDefault]) => [key, [0, 25, 50, 75, 100].includes(Number(saved[key])) && saved[key] !== undefined ? Number(saved[key]) : byDefault]))
}
