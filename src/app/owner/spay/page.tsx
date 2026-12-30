import { requireOwner } from '@/lib/auth'
import { naira, termName } from '@/lib/plans'
import { decidePayment, saveBank } from '../actions'

const STATUS: Record<string, string> = { pending: 'Waiting', paid: 'Paid', rejected: 'Rejected' }

export default async function SchoolPayments() {
  const supabase = await requireOwner()
  const [{ data: payments }, { data: settings }] = await Promise.all([
    supabase.from('plan_payments').select('id, students, amount, method, status, reference, depositor, depositor_bank, paid_on, created_at, schools ( name ), terms ( term_no, session_year )').order('created_at', { ascending: false }),
    supabase.from('platform_settings').select('bank_details').maybeSingle(),
  ])
  const rows = payments ?? []
  const total = rows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0)
  const waiting = rows.filter((p) => p.status === 'pending' && p.method === 'transfer')
  return (
    <>
      <h2>School Payments</h2>
      <div className="stats">
        <div className="stat"><b>{naira(total)}</b>Received</div>
        <div className="stat"><b>{waiting.length}</b>Transfers to check</div>
      </div>
      <form action={saveBank} className="card">
        <b>Bank account schools transfer to</b>
        <label htmlFor="bk">Shown to schools on their Plan &amp; Billing page</label>
        <input id="bk" name="bank_details" type="text" defaultValue={settings?.bank_details ?? ''} placeholder="Bank · account number · account name" />
        <p style={{ margin: '12px 0 0' }}><button className="btn g">Save</button></p>
      </form>
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Date</th><th>School</th><th>Term</th><th>Students</th><th>Amount</th><th>Paid by</th><th>Details</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const school = p.schools as unknown as { name: string } | null
                const term = p.terms as unknown as { term_no: number; session_year: number } | null
                return (
                  <tr key={p.id}>
                    <td>{p.created_at.slice(0, 10)}</td>
                    <td>{school?.name ?? '—'}</td>
                    <td>{term ? termName(term) : '—'}</td>
                    <td>{p.students}</td>
                    <td>{naira(p.amount)}</td>
                    <td>{p.method === 'paystack' ? 'Paystack' : 'Bank transfer'}</td>
                    <td>{p.method === 'transfer' ? [p.depositor, p.depositor_bank, `Ref ${p.reference.split(':').slice(1).join(':')}`, p.paid_on].filter(Boolean).join(' · ') : p.reference}</td>
                    <td className={p.status === 'paid' ? 'ok' : p.status === 'rejected' ? 'no' : ''}>{STATUS[p.status] ?? p.status}</td>
                    <td>
                      {p.status === 'pending' && p.method === 'transfer' ? (
                        <>
                          <form action={decidePayment}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="decision" value="paid" />
                            <button className="lnk">Confirm</button>
                          </form>
                          {' · '}
                          <form action={decidePayment}>
                            <input type="hidden" name="id" value={p.id} />
                            <input type="hidden" name="decision" value="rejected" />
                            <button className="lnk">Reject</button>
                          </form>
                        </>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!rows.length ? <tr><td colSpan={9} className="hint">No payments yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
