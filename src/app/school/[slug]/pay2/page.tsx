import { FEATURE_MIN, planAllows } from '@/lib/plan-features'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termFees, termsAndRooms } from '@/lib/fees-data'
import { ledger } from '@/lib/fees'
import { ACCOUNT_COLUMNS, accountFor, bankLine, type Account } from '@/lib/bank'
import { schoolKey } from '@/lib/paystack'
import { naira, termName } from '@/lib/plans'
import { FilterSelect } from '@/components/filter-select'
import { Notice } from '../notice'
import { PayForm } from './pay-form'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; term?: string }> }
const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }
const STATUS: Record<string, string> = { success: 'Success', pending_review: 'Being checked by the school', rejected: 'Not accepted', voided: 'Cancelled' }

export default async function PayFees({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, first_name, surname').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>Pay fees</h2><div className="card">This page is for students and their parents. Staff record payments under Invoice &amp; Receipts.</div></>)
  const { terms, rooms } = await termsAndRooms(supabase, school.id)
  const term = terms.find((x) => x.id === q.term) ?? terms.find((x) => x.is_current) ?? terms[0]
  if (!term) return (<><h2>Pay fees</h2><div className="card">Your school has not set up a term yet.</div></>)
  const [{ students, bills, paid }, { data: history }, { data: banks }, key] = await Promise.all([
    termFees(supabase, school.id, term.id),
    supabase.from('payments').select('id, amount, method, status, paid_at, receipts ( number )').eq('student_id', me.id).order('paid_at', { ascending: false }),
    supabase.from('school_bank_accounts').select(ACCOUNT_COLUMNS).eq('school_id', school.id).order('is_main', { ascending: false }).order('label'),
    schoolKey(school.id),
  ])
  const pupil = students.find((s) => s.id === me.id)
  const book = pupil ? ledger(pupil, bills, paid) : null
  const accounts = (banks ?? []) as Account[]
  // What is left to pay into each of the school's accounts, so a transfer goes to the right one.
  const owed = accounts
    .map((a) => {
      const mine = (book?.lines ?? []).filter((l) => l.left > 0 && accountFor(l.bill.account_id, accounts)?.id === a.id)
      return { id: a.id, label: a.label, line: bankLine(a), left: mine.reduce((n, l) => n + l.left, 0), bills: mine.map((l) => l.bill.name).join(', ') }
    })
    .filter((a) => a.left > 0)
  const waiting = (history ?? []).filter((h) => h.status === 'pending_review').reduce((n, h) => n + Number(h.amount), 0)
  return (
    <>
      <h2>Pay fees</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="card"><FilterSelect name="term" label="Term" options={terms.map((x) => [x.id, termName(x)] as [string, string])} /></div>
      {pupil && book ? (
        <div className="card">
          <b>{me.first_name} {me.surname}</b> · Class: {rooms.find((r) => r.id === pupil.classroom_id)?.name ?? '—'}
          {book.lines.length ? (
            <div className="tw">
              <table>
                <thead><tr><th>Bill</th>{accounts.length > 1 ? <th>Paid into</th> : null}<th>Due</th><th>Amount</th><th>Left to pay</th></tr></thead>
                <tbody>
                  {book.lines.map((l) => (
                    <tr key={l.bill.id}>
                      <td>{l.bill.name} <span className="hint">{l.bill.compulsory ? 'compulsory' : 'optional'}</span></td>
                      {accounts.length > 1 ? <td>{accountFor(l.bill.account_id, accounts)?.label}</td> : null}
                      <td>{l.bill.due_on ?? '—'}</td>
                      <td>{naira(l.due)}</td>
                      <td>{l.left ? naira(l.left) : <span className="ok">Paid ✓</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="hint" style={{ margin: '8px 0 0' }}>There are no bills for you this term.</p>}
          {book.lines.length && book.left <= 0 ? <p className="ok" style={{ margin: '10px 0 0' }}>Everything for this term is paid. Thank you! 🎉</p> : null}
          {book.left > 0 ? (
            <>
              <p style={{ margin: '10px 0' }}>Left to pay: <b>{naira(book.left)}</b>{book.balance > 0 && book.balance < book.left ? <> · compulsory: <b>{naira(book.balance)}</b></> : null}{waiting ? <span className="hint"> · {naira(waiting)} is being checked by the school</span> : null}</p>
              {planAllows(school.plan, FEATURE_MIN.onlinePay) ? (
                <PayForm slug={slug} termId={term.id} left={book.left} mustPay={book.balance} online={!!key} accounts={owed} today={new Date().toISOString().slice(0, 10)} />
              ) : <p className="hint">Please pay at the school office. Your receipt will appear under your payment history.</p>}
            </>
          ) : null}
        </div>
      ) : <div className="card">Your record is not active. Please contact the school.</div>}
      <div className="card">
        <b>Payment history and receipts</b>
        {(history ?? []).map((h) => {
          const receipt = h.receipts as unknown as { number: string }[] | { number: string } | null
          const number = Array.isArray(receipt) ? receipt[0]?.number : receipt?.number
          return (
            <p key={h.id} style={{ margin: '6px 0 0' }}>
              {h.paid_at.slice(0, 10)} · {naira(h.amount)} · {METHOD[h.method] ?? h.method} · {STATUS[h.status] ?? h.status}{number && h.status !== 'pending_review' ? <> · <Link href={`/school/${slug}/receipt/${h.id}`}>{number}</Link></> : null}
            </p>
          )
        })}
        {!history?.length ? <p className="hint" style={{ margin: '6px 0 0' }}>No payments yet.</p> : null}
      </div>
    </>
  )
}
