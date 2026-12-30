import { getSchool } from '@/lib/school'
import { describeKey, schoolKey } from '@/lib/paystack'
import { BankFields } from '@/components/bank-fields'
import { ACCOUNT_COLUMNS, bankLine, type Account } from '@/lib/bank'
import { Modal } from '@/components/modal'
import { mainSchoolAccount, removeSchoolAccount, saveSchoolAccount, saveSchoolPaystack } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function PaymentSettings({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin, canFinance } = await getSchool(slug)
  if (!canFinance) return (<><h2>Payment Settings</h2><div className="card">You do not have access to payment settings.</div></>)
  const [{ data: banks }, paystack] = await Promise.all([
    supabase.from('school_bank_accounts').select(ACCOUNT_COLUMNS).eq('school_id', school.id).order('is_main', { ascending: false }).order('label'),
    schoolKey(school.id).then(describeKey),
  ])
  const accounts = (banks ?? []) as Account[]
  const form = (a?: Account) => (
    <form action={saveSchoolAccount}>
      <input type="hidden" name="slug" value={slug} />
      {a ? <input type="hidden" name="id" value={a.id} /> : null}
      <label htmlFor={`${a?.id ?? 'new'}-lb`}>What is this account for?</label>
      <input id={`${a?.id ?? 'new'}-lb`} name="label" type="text" placeholder="School fees, PTA, Excursion…" defaultValue={a?.label ?? ''} required />
      <BankFields id={a?.id ?? 'new'} value={a} required />
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save bank account</button></p>
    </form>
  )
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
        <div className="card">
          <b>Bank accounts for transfers</b>
          <p className="hint" style={{ margin: '4px 0 0' }}>Add one account, or several: school fees, PTA, excursion and so on. Under Bills &amp; Fees you choose which account each bill is paid into; a bill with none chosen goes to the main account. Parents see the right account when they choose “Pay by bank transfer”.</p>
          <div className="tw">
            <table>
              <thead><tr><th>Account</th><th>Bank details</th><th></th></tr></thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.id}>
                    <td>{a.label} {a.is_main ? <span className="ok">Main</span> : null}</td>
                    <td>{bankLine(a)}</td>
                    <td>
                      {canAdmin ? (
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                          <Modal label="Edit" title={`Edit ${a.label}`} className="lnk">{form(a)}</Modal>
                          {!a.is_main ? (
                            <form action={mainSchoolAccount}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="id" value={a.id} />
                              <button className="lnk">Make main</button>
                            </form>
                          ) : null}
                          <form action={removeSchoolAccount}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={a.id} />
                            <button className="lnk" aria-label={`Remove ${a.label}`}>✕</button>
                          </form>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {!accounts.length ? <tr><td colSpan={3} className="hint">No bank account yet. Parents cannot pay by transfer until you add one.</td></tr> : null}
              </tbody>
            </table>
          </div>
          {canAdmin ? <p style={{ margin: '12px 0 0' }}><Modal label="+ Add bank account" title="Add bank account">{form()}</Modal></p> : null}
          {paystack && accounts.length > 1 ? <p className="hint" style={{ margin: '10px 0 0' }}>Paystack pays everything into the one bank account set in your Paystack dashboard, whichever bill it is for. Only bank transfers are split between these accounts.</p> : null}
        </div>
      </fieldset>
      {!canAdmin ? <p className="hint">Only the school admin can change these.</p> : null}
    </>
  )
}
