import { FEATURE_MIN, planAllows } from '@/lib/plan-features'
import { UpgradeCard } from '../plan-wall'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { naira } from '@/lib/plans'
import { PERIOD, SECTION, isMonth, payLines, recentMonths, type PayLine } from '@/lib/payroll'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { ExportLink } from '@/components/export-link'
import { deleteExpense, payrollStep, saveExpense } from '../school-life'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; tab?: string; month?: string }> }
type Expense = { id: string; item: string; category: string; amount: number; spent_on: string; payroll_month: string | null }
const STATUS: Record<string, string> = { draft: 'Draft', submitted: 'Submitted, waiting for the school admin', verified: 'Verified, ready to pay', paid: 'Paid' }

export default async function ExpensesAndPayroll({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canFinance, canAdmin, isOwner } = await getSchool(slug)
  if (!canFinance) return (<><h2>Expenses &amp; Payroll</h2><div className="card">Only the school admin and accountant can see expenses and payroll.</div></>)
  const payroll = q.tab === 'payroll'
  const today = new Date().toISOString().slice(0, 10)
  const head = (what: string, query?: Record<string, string>) => (
    <>
      <h2>Expenses &amp; Payroll</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <p style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <ExportLink slug={slug} what={what} query={query} />
        <Link href={`/school/${slug}/exp`} className={payroll ? 'btn g' : 'btn'}>Expenses</Link>
        <Link href={`/school/${slug}/exp?tab=payroll`} className={payroll ? 'btn' : 'btn g'}>Payroll</Link>
      </p>
    </>
  )

  if (!payroll) {
    const { data } = await supabase.from('expenses').select('id, item, category, amount, spent_on, payroll_month').eq('school_id', school.id).order('spent_on', { ascending: false }).limit(500)
    const list = (data ?? []) as Expense[]
    const month = today.slice(0, 7)
    const form = (e?: Expense) => (
      <form action={saveExpense}>
        <input type="hidden" name="slug" value={slug} />
        {e ? <input type="hidden" name="id" value={e.id} /> : null}
        <label>Item</label>
        <input name="item" type="text" defaultValue={e?.item ?? ''} aria-label="Item" required />
        <label>Category</label>
        <input name="category" type="text" list="exp-cat" defaultValue={e?.category ?? ''} placeholder="Diesel, Repairs, Stationery…" aria-label="Category" />
        <datalist id="exp-cat">{[...new Set(list.map((x) => x.category))].map((c) => <option key={c} value={c} />)}</datalist>
        <div className="row">
          <div><label>Amount (₦)</label><input name="amount" type="number" min={0} step="0.01" defaultValue={e ? Number(e.amount) : ''} aria-label="Amount" required /></div>
          <div><label>Date</label><input name="spent_on" type="date" defaultValue={e?.spent_on ?? today} aria-label="Date" /></div>
        </div>
        <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
      </form>
    )
    return (
      <>
        {head('expenses')}
        <div className="stats">
          <div className="stat">Spent this month<b>{naira(list.filter((e) => e.spent_on.startsWith(month)).reduce((n, e) => n + Number(e.amount), 0))}</b></div>
          <div className="stat">Spent in all<b>{naira(list.reduce((n, e) => n + Number(e.amount), 0))}</b></div>
        </div>
        <div className="card">
          <Modal label="+ New expense" title="Add new">{form()}</Modal>
          <div className="tw">
            <table>
              <thead><tr><th>Item</th><th>Category</th><th>Amount</th><th>Date</th><th></th></tr></thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id}>
                    <td>{e.item}</td>
                    <td>{e.category}</td>
                    <td>{naira(e.amount)}</td>
                    <td>{e.spent_on}</td>
                    <td>
                      {e.payroll_month ? <span className="hint">from payroll</span> : (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <Modal label="Edit" title="Edit expense" className="lnk">{form(e)}</Modal>
                          <form action={deleteExpense}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={e.id} />
                            <button className="lnk" aria-label={`Remove ${e.item}`}>✕</button>
                          </form>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!list.length ? <tr><td colSpan={5} className="hint">No expenses recorded yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>
      </>
    )
  }

  if (!isOwner && !planAllows(school.plan, FEATURE_MIN.payroll)) return (<>{head('Payroll')}<UpgradeCard slug={slug} need={FEATURE_MIN.payroll} what="Payroll" staff /></>)
  const { data: runs } = await supabase.from('payroll_runs').select('month, status, total, lines').eq('school_id', school.id).order('month', { ascending: false })
  const months = [...new Set([...recentMonths(today), ...(runs ?? []).map((r) => r.month as string)])].sort().reverse()
  const month = isMonth(q.month ?? '') && months.includes(q.month!) ? q.month! : months[0]
  const run = (runs ?? []).find((r) => r.month === month)
  const status = (run?.status as string) ?? 'draft'
  let lines: PayLine[]
  if (status === 'draft') {
    // A draft always shows the staff list as it is now. Once submitted, the lines are a fixed copy.
    const [{ data: staff }, { data: pay }] = await Promise.all([
      supabase.from('staff').select('id, title, surname, first_name, position, section').eq('school_id', school.id).eq('status', 'active').order('surname'),
      supabase.from('staff_pay').select('staff_id, salary, pay_period, tax_id, bank_name, account_number, account_name').eq('school_id', school.id),
    ])
    lines = payLines(staff ?? [], pay ?? [])
  } else lines = (run?.lines ?? []) as PayLine[]
  const total = lines.reduce((n, l) => n + l.monthly, 0)
  const step = (name: string, label: string, className = 'btn') => (
    <form action={payrollStep}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="month" value={month} />
      <input type="hidden" name="step" value={name} />
      <button className={className}>{label}</button>
    </form>
  )
  return (
    <>
      {head('payroll', { month })}
      <div className="stats">
        <div className="stat">Staff on payroll<b>{lines.length}</b></div>
        <div className="stat">Monthly payroll<b>{naira(total)}</b></div>
      </div>
      <div className="card">
        <div className="row">
          <FilterSelect name="month" label="Payroll month" options={months.map((m) => [m, m] as [string, string])} />
          <div><label>Status</label><p style={{ margin: '8px 0 0' }}><b className={status === 'paid' ? 'ok' : undefined}>{STATUS[status]}</b></p></div>
        </div>
        <p className="hint" style={{ margin: '10px 0' }}>Steps: the accountant prepares and submits the payroll, the school admin verifies it, then salaries can be paid.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {status === 'draft' ? step('submit', 'Submit for verification') : null}
          {status === 'submitted' && canAdmin ? step('verify', 'Verify payroll') : null}
          {status === 'verified' && canAdmin ? step('paid', 'Mark salaries as paid') : null}
          {(status === 'submitted' || status === 'verified') && canAdmin ? step('back', 'Send back to draft', 'btn g') : null}
        </div>
        {status === 'submitted' && !canAdmin ? <p className="hint" style={{ margin: '8px 0 0' }}>Waiting for the school admin to verify.</p> : null}
        {status === 'paid' ? <p className="hint" style={{ margin: '8px 0 0' }}>This month is closed. It appears under Expenses as “Staff salaries, {month}”.</p> : null}
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th>Position</th><th>Section</th><th>Salary</th><th>Monthly</th><th>TAX ID</th><th>Salary account</th>{status === 'draft' ? <th></th> : null}</tr></thead>
            <tbody>
              {lines.map((l) => (
                <tr key={l.staff_id}>
                  <td>{l.name}</td>
                  <td>{l.position}</td>
                  <td>{SECTION[l.section] ?? l.section}</td>
                  <td>{l.salary ? `${naira(l.salary)} / ${PERIOD[l.pay_period] ?? l.pay_period}` : <span className="no">Not set</span>}</td>
                  <td>{naira(l.monthly)}</td>
                  <td>{l.tax_id ?? '—'}</td>
                  <td>{l.account || '—'}</td>
                  {status === 'draft' ? <td><Link href={`/school/${slug}/staff/${l.staff_id}`} className="lnk">Edit</Link></td> : null}
                </tr>
              ))}
              {!lines.length ? <tr><td colSpan={8} className="hint">No active staff yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>Includes the principal, vice principal, head teachers, school accountant and all teachers. A weekly salary counts as 52 weeks spread over 12 months.</p>
      </div>
    </>
  )
}
