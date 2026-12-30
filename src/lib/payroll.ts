// Payroll sums. A weekly salary is 52 weeks spread over 12 months; a yearly one is divided by 12.
export type PayLine = { staff_id: string; name: string; position: string; section: string; salary: number; pay_period: string; monthly: number; tax_id: string | null; account: string }

export function monthly(salary: number, period: string): number {
  const a = Number(salary) || 0
  return period === 'week' ? Math.round((a * 52) / 12) : period === 'year' ? Math.round(a / 12) : a
}

export const PERIOD: Record<string, string> = { week: 'Week', month: 'Month', year: 'Year' }
export const SECTION: Record<string, string> = { all: 'Nursery, primary and secondary', nursery_primary: 'Nursery & Primary', secondary: 'Secondary' }
export const isMonth = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v)

// This month and the months before it, newest first.
export function recentMonths(today: string, count = 6): string[] {
  let y = Number(today.slice(0, 4))
  let m = Number(today.slice(5, 7))
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m -= 1
    if (m === 0) { m = 12; y -= 1 }
  }
  return out
}

type StaffRow = { id: string; title: string | null; surname: string; first_name: string; position: string; section: string }
type PayRow = { staff_id: string; salary: number; pay_period: string; tax_id: string | null; bank_name: string | null; account_number: string | null; account_name: string | null }

export function payLines(staff: StaffRow[], pay: PayRow[]): PayLine[] {
  const of = new Map(pay.map((p) => [p.staff_id, p]))
  return staff.map((s) => {
    const p = of.get(s.id)
    return {
      staff_id: s.id, name: `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`, position: s.position, section: s.section,
      salary: Number(p?.salary ?? 0), pay_period: p?.pay_period ?? 'month', monthly: monthly(Number(p?.salary ?? 0), p?.pay_period ?? 'month'),
      tax_id: p?.tax_id ?? null, account: p?.bank_name && p.account_number && p.account_name ? `${p.bank_name} · ${p.account_number} · ${p.account_name}` : '',
    }
  })
}
