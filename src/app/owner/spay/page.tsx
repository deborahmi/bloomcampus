import { requireOwner } from '@/lib/auth'
import { naira, termName } from '@/lib/plans'
import { BankFields } from '@/components/bank-fields'
import { describeKey, platformKey } from '@/lib/paystack'
import { decidePayment, removePaystack, saveBank, savePaystack } from '../actions'

const STATUS: Record<string, string> = { pending: 'Waiting', paid: 'Paid', rejected: 'Rejected' }

export default async function SchoolPayments({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const q = await searchParams
  const supabase = await requireOwner()
  const [{ data: payments }, { data: settings }] = await Promise.all([
    supabase.from('plan_payments').select('id, students, amount, method, status, reference, depositor, depositor_bank, paid_on, created_at, schools ( name ), terms ( term_no, session_year )').order('created_at', { ascending: false }),
    supabase.from('platform_settings').select('bank_name, account_number, account_name').maybeSingle(),
  ])
  const paystack = describeKey(await platformKey())
  const rows = payments ?? []
  const total = rows.filter((p) => p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0)
  const waiting = rows.filter((p) => p.status === 'pending' && p.method === 'transfer')
  return (
    <>
      <h2>School Payments</h2>
      {q.error ? <p role="alert" className="card no">{q.error}</p> : null}
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="stats">
        <div className="stat"><b>{naira(total)}</b>Received</div>
        <div className="stat"><b>{waiting.length}</b>Transfers to check</div>
      </div>
      <div className="card">
        <b>Paystack (your own account)</b>
        <p style={{ margin: '6px 0' }}>
          {paystack ? <span className="ok">Connected · {paystack.mode} key ending in {paystack.ending}</span> : <span className="no">Not connected. Schools can only pay by bank transfer.</span>}
        </p>
        <form action={savePaystack}>
          <label htmlFor="psk">{paystack ? 'Replace with another secret key' : 'Paystack secret key'}</label>
          <input id="psk" name="paystack_secret" type="password" autoComplete="off" placeholder="sk_live_… or sk_test_…" required />
          <p className="hint" style={{ margin: '6px 0 0' }}>In your Paystack dashboard, open Settings, then API Keys &amp; Webhooks, and copy the Secret Key. It is checked with Paystack before saving, and is never shown again here.</p>
          <p style={{ margin: '12px 0 0' }}><button className="btn g">{paystack ? 'Replace key' : 'Connect Paystack'}</button></p>
        </form>
        {paystack ? (
          <form action={removePaystack} style={{ marginTop: 8 }}>
            <button className="lnk">Disconnect Paystack</button>
          </form>
        ) : null}
      </div>
      <form action={saveBank} className="card">
        <b>Bank account schools transfer to</b>
        <p className="hint" style={{ margin: '4px 0 0' }}>Shown to schools on their Plan &amp; Billing page.</p>
        <BankFields id="ow" value={settings} required />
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
