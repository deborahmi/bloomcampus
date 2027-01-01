import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termFees, termsAndRooms } from '@/lib/fees-data'
import { ledger } from '@/lib/fees'
import { naira, termName } from '@/lib/plans'
import { FilterSelect } from '@/components/filter-select'
import { recordPayment } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; term?: string; class?: string; student?: string }> }
const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }

export default async function InvoicesReceipts({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canFinance } = await getSchool(slug)
  if (!canFinance) return (<><h2>Invoices &amp; Receipts</h2><div className="card">Only the school admin or accountant can record payments.</div></>)
  const { terms, rooms } = await termsAndRooms(supabase, school.id)
  const term = terms.find((x) => x.id === q.term) ?? terms.find((x) => x.is_current) ?? terms[0]
  if (!term) return (<><h2>Invoices &amp; Receipts</h2><div className="card">Add a term first, under Academics, then Academic Terms.</div></>)
  const { students, bills, paid } = await termFees(supabase, school.id, term.id, q.class || undefined)
  const pupil = students.find((s) => s.id === q.student)
  const book = pupil ? ledger(pupil, bills, paid) : null
  const { data: history } = pupil
    ? await supabase.from('payments').select('id, amount, method, status, paid_at, receipts ( number )').eq('school_id', school.id).eq('student_id', pupil.id).order('paid_at', { ascending: false })
    : { data: null }
  return (
    <>
      <h2>Invoices &amp; Receipts</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Pick a student to see their invoice for the term, record money received and print the receipt.</div>
      <div className="card">
        <div className="row">
          <FilterSelect name="term" label="Term" options={terms.map((x) => [x.id, termName(x)] as [string, string])} />
          <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...rooms.map((r) => [r.id, r.name] as [string, string])]} />
          <FilterSelect name="student" label="Student" options={[['', 'Choose a student'], ...students.map((s) => [s.id, `${s.surname} ${s.first_name} (${s.admission_no})`] as [string, string])]} />
        </div>
      </div>
      {pupil && book ? (
        <>
          <div className="card">
            <b>{pupil.first_name} {pupil.surname}</b> · Class: {rooms.find((r) => r.id === pupil.classroom_id)?.name ?? '—'}{school.boarding_mode === 'both' ? ` · ${pupil.residence === 'boarding' ? 'Boarder' : 'Day student'}` : ''} · {termName(term)}
            <div className="tw">
              <table>
                <thead>
                  <tr><th>Bill</th><th>Due</th><th>Amount</th><th>Paid</th><th>Left to pay</th></tr>
                </thead>
                <tbody>
                  {book.lines.map((l) => (
                    <tr key={l.bill.id}>
                      <td>{l.bill.name} <span className="hint">{l.bill.compulsory ? 'compulsory' : 'optional'}</span></td>
                      <td>{l.bill.due_on ?? '—'}</td>
                      <td>{naira(l.due)}</td>
                      <td>{naira(l.paid)}</td>
                      <td>{l.left ? naira(l.left) : <span className="ok">Paid ✓</span>}</td>
                    </tr>
                  ))}
                  {!book.lines.length ? <tr><td colSpan={5} className="hint">No bills apply to this student this term.</td></tr> : null}
                </tbody>
              </table>
            </div>
            <p style={{ margin: '10px 0 0' }}>Total: <b>{naira(book.due)}</b> · Paid: <b>{naira(book.paid)}</b> · Left to pay: <b>{naira(book.left)}</b></p>
          </div>
          {book.left > 0 ? (
            <form action={recordPayment} className="card">
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="term_id" value={term.id} />
              <input type="hidden" name="student_id" value={pupil.id} />
              <b>Record a payment</b>
              <div className="row">
                <div><label htmlFor="pa">Amount received (₦)</label><input id="pa" name="amount" type="number" min={1} max={book.left} step="0.01" defaultValue={book.left} required /></div>
                <div>
                  <label htmlFor="pm">Paid by</label>
                  <select id="pm" name="method">
                    <option value="cash">Cash</option>
                    <option value="pos">POS</option>
                    <option value="bank_transfer">Bank transfer</option>
                  </select>
                </div>
                <div><label htmlFor="pd">Payment date</label><input id="pd" name="paid_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} /></div>
              </div>
              <div className="row">
                <div><label htmlFor="pr">Teller No. / Ref. (optional)</label><input id="pr" name="reference" type="text" /></div>
                <div><label htmlFor="pn">Note (optional)</label><input id="pn" name="note" type="text" /></div>
              </div>
              <p className="hint">The money goes to compulsory bills first, then the earliest due date.</p>
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save and open receipt</button></p>
            </form>
          ) : book.lines.length ? <p className="card ok">Everything for this term is paid. 🎉</p> : null}
          <div className="card">
            <b>Payment history and receipts</b>
            {(history ?? []).map((h) => {
              const receipt = (h.receipts as unknown as { number: string }[] | { number: string } | null)
              const number = Array.isArray(receipt) ? receipt[0]?.number : receipt?.number
              return (
                <p key={h.id} style={{ margin: '6px 0 0' }}>
                  {h.paid_at.slice(0, 10)} · {naira(h.amount)} · {METHOD[h.method] ?? h.method} · {h.status === 'success' ? 'Success' : 'Cancelled'} · <Link href={`/school/${slug}/receipt/${h.id}`}>{number ?? 'Receipt'}</Link>
                </p>
              )
            })}
            {!history?.length ? <p className="hint" style={{ margin: '6px 0 0' }}>No payments yet.</p> : null}
          </div>
        </>
      ) : null}
    </>
  )
}
