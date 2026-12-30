import { getSchool } from '@/lib/school'
import { describeKey, schoolKey } from '@/lib/paystack'
import { BankFields } from '@/components/bank-fields'
import { saveSchoolBank, saveSchoolPaystack } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function PaymentSettings({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin, canFinance } = await getSchool(slug)
  if (!canFinance) return (<><h2>Payment Settings</h2><div className="card">You do not have access to payment settings.</div></>)
  const [{ data: bank }, paystack] = await Promise.all([
    supabase.from('school_pay_settings').select('bank_name, account_number, account_name').eq('school_id', school.id).maybeSingle(),
    schoolKey(school.id).then(describeKey),
  ])
  return (
    <>
      <h2>Payment Settings</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Fees are paid straight to your school: into your own Paystack account or your own bank account. Bloom Campus never holds the money.</div>
      <fieldset disabled={!canAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
        <div className="card">
          <b>Paystack (your school’s own account)</b>
          <p style={{ margin: '6px 0' }}>{paystack ? <span className="ok">Connected · {paystack.mode} key ending in {paystack.ending}</span> : <span className="no">Not connected. Parents can only pay by bank transfer or at the school.</span>}</p>
          <form action={saveSchoolPaystack}>
            <input type="hidden" name="slug" value={slug} />
            <label htmlFor="psk">{paystack ? 'Replace with another secret key' : 'Paystack secret key'}</label>
            <input id="psk" name="paystack_secret" type="password" autoComplete="off" placeholder="sk_live_… or sk_test_…" required />
            <p className="hint" style={{ margin: '6px 0 0' }}>In your Paystack dashboard, open Settings, then API Keys &amp; Webhooks, and copy the Secret Key. It is checked with Paystack before saving, and is never shown again.</p>
            <p style={{ margin: '12px 0 0' }}><button className="btn g">{paystack ? 'Replace key' : 'Connect Paystack'}</button></p>
          </form>
          {paystack ? (
            <form action={saveSchoolPaystack} style={{ marginTop: 8 }}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="remove" value="yes" />
              <button className="lnk">Disconnect Paystack</button>
            </form>
          ) : null}
        </div>
        <form action={saveSchoolBank} className="card">
          <input type="hidden" name="slug" value={slug} />
          <b>Bank account for transfers</b>
          <p className="hint" style={{ margin: '4px 0 0' }}>Parents see this when they choose “Pay by bank transfer”. The accountant confirms each transfer under Fees Status.</p>
          <BankFields id="sch" value={bank} required />
          <p style={{ margin: '12px 0 0' }}><button className="btn g">Save bank account</button></p>
        </form>
      </fieldset>
      {!canAdmin ? <p className="hint">Only the school admin can change these.</p> : null}
    </>
  )
}
