import { getSchool } from '@/lib/school'
import { billingState } from '@/lib/billing'
import { RATE, TERM_DAYS, cap, naira, termName } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { GRACE_DAYS, PAUSED } from '@/lib/plan-lock'
import { bankLine } from '@/lib/bank'
import { landingContent } from '@/lib/landing-data'
import { Notice } from '../notice'
import { switchPlan } from './actions'
import { PayBox } from './pay-box'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }
const STATUS: Record<string, string> = { pending: 'Being checked', paid: 'Paid', rejected: 'Not accepted' }

export default async function Billing({ params, searchParams }: Props) {
  const { slug } = await params
  const { error, ok } = await searchParams
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) return (<><h2>Plan &amp; Billing</h2><div className="card">Only the school admin can see billing.</div></>)
  const landing = await landingContent()
  const [bill, { data: settings }] = await Promise.all([billingState(supabase, school), supabase.from('platform_settings').select('bank_name, account_number, account_name').maybeSingle()])
  const { term, rate, active, covered, left } = bill
  const ends = term ? new Date(new Date(term.starts_on).getTime() + TERM_DAYS * 86400000).toISOString().slice(0, 10) : ''
  return (
    <>
      <h2>Plan &amp; Billing</h2>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      <div className="note">Registering a school on Bloom Campus is free. You pay per student, per term. A billing term is {TERM_DAYS} days. Please pay within the first {GRACE_DAYS} days of the term: after that, {PAUSED} are paused until the term is fully paid. Everything else keeps working, and a bank transfer that is still being checked does not pause anything.</div>
      <div className="card">
        <div className="stats">
          <div className="stat"><span className="hint">Plan</span><b>{cap(school.plan)}</b></div>
          <div className="stat"><span className="hint">Active students</span><b>{active}</b></div>
          <div className="stat"><span className="hint">Rate per student</span><b>{naira(rate)}</b></div>
          <div className="stat"><span className="hint">This term’s bill</span><b>{naira(active * rate)}</b></div>
        </div>
        {term ? (
          <>
            <p className="hint">{termName(term)} · {TERM_DAYS} days: {term.starts_on} to {ends} · {active} students × {naira(rate)}</p>
            <span className="hint">Paid for {covered} of {active} students.{bill.waiting ? ` ${naira(bill.waiting)} by transfer is being checked.` : ''}</span>{' '}
            {left > 0 ? (
              <Modal label={`Pay for ${left} students (${naira(left * rate)})`} title="Pay Bloom Campus" wide>
                <p><b>{termName(term)}</b> · {active} active students · {covered} paid for · <b>{left}</b> left</p>
                <PayBox slug={slug} left={left} rate={rate} bank={bankLine(settings)} today={new Date().toISOString().slice(0, 10)} />
              </Modal>
            ) : active > 0 ? <span className="ok">Fully paid for this term ✓</span> : null}
          </>
        ) : (
          <p className="hint">Set the current term under Academics, then Academic Terms, to see this term’s bill.</p>
        )}
      </div>
      <div className="card">
        <b>Payments to Bloom Campus</b>
        <div className="tw">
          <table>
            <thead>
              <tr><th>Date</th><th>Students</th><th>Amount</th><th>Paid by</th><th>Reference</th><th>Status</th></tr>
            </thead>
            <tbody>
              {bill.payments.map((p) => (
                <tr key={p.id}>
                  <td>{p.created_at.slice(0, 10)}</td>
                  <td>{p.students}</td>
                  <td>{naira(p.amount)}</td>
                  <td>{p.method === 'paystack' ? 'Paystack' : 'Bank transfer'}</td>
                  <td>{p.method === 'transfer' ? p.reference.split(':').slice(1).join(':') : p.reference}</td>
                  <td className={p.status === 'paid' ? 'ok' : p.status === 'rejected' ? 'no' : ''}>{STATUS[p.status] ?? p.status}</td>
                </tr>
              ))}
              {!bill.payments.length ? <tr><td colSpan={6} className="hint">No payments yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
      <h3>Compare plans</h3>
      <div className="plans">
        {landing.pricing.plans.map((p) => {
          const key = p.name.toLowerCase()
          return (
            <div key={p.name} className={`plan ${key === school.plan ? 'on' : ''}`}>
              <h3>{p.name}</h3>
              <div className="pr">{naira(RATE[key] ?? p.price)}</div>
              <div className="hint">per student per term</div>
              <ul>
                {p.items.map((i) => <li key={i.text} className={i.on ? '' : 'no'}>{i.on ? '✓ ' : ''}{i.text}</li>)}
                <li>Support: <b>{p.support}</b></li>
              </ul>
              {key === school.plan ? (
                <span className="ok">Your plan</span>
              ) : (
                <form action={switchPlan}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="plan" value={key} />
                  <button className="btn g">Switch to {p.name}</button>
                </form>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}
