'use client'

import { useState } from 'react'
import { studentPaystack, studentTransfer } from '../student-pay'

type Owed = { id: string; label: string; line: string; left: number; bills: string }
const money = (n: number) => `₦${n.toLocaleString('en-NG')}`

export function PayForm({ slug, termId, left, mustPay, online, accounts, today }: { slug: string; termId: string; left: number; mustPay: number; online: boolean; accounts: Owed[]; today: string }) {
  const [amount, setAmount] = useState(mustPay || left)
  const [how, setHow] = useState<'paystack' | 'transfer' | null>(null)
  const [into, setInto] = useState(accounts[0]?.id ?? '')
  const base = mustPay || left
  const part = (share: number) => Math.max(1, Math.round(base * share))
  const account = accounts.find((a) => a.id === into) ?? accounts[0]
  // One transfer goes to one account, so it cannot be more than the bills paid into that account.
  const sending = account ? Math.min(amount, account.left) : amount
  const hidden = (value: number) => (
    <>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="term_id" value={termId} />
      <input type="hidden" name="amount" value={value} />
    </>
  )
  return (
    <>
      <label htmlFor="pya">Amount to pay now (₦)</label>
      <input id="pya" type="number" min={1} max={left} value={amount || ''} onChange={(e) => setAmount(Math.min(left, Math.max(0, Number(e.target.value) || 0)))} />
      <p style={{ margin: '8px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className="btn g" onClick={() => setAmount(part(0.25))}>Quarter</button>
        <button type="button" className="btn g" onClick={() => setAmount(part(0.5))}>Half</button>
        <button type="button" className="btn g" onClick={() => setAmount(left)}>Full</button>
      </p>
      <p style={{ margin: '8px 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" className={how === 'paystack' ? 'btn' : 'btn g'} aria-pressed={how === 'paystack'} onClick={() => setHow('paystack')}>Pay with Paystack</button>
        <button type="button" className={how === 'transfer' ? 'btn' : 'btn g'} aria-pressed={how === 'transfer'} onClick={() => setHow('transfer')}>Pay by bank transfer</button>
      </p>
      {how === 'paystack' ? (
        online ? (
          <form action={studentPaystack}>
            {hidden(amount)}
            <label htmlFor="pye">Email for the Paystack receipt</label>
            <input id="pye" name="email" type="email" autoComplete="email" required />
            <p style={{ margin: '12px 0 0' }}><button className="btn">Continue to Paystack ({money(amount)})</button></p>
          </form>
        ) : <p className="hint">Your school has not switched on online payment yet. Please pay by bank transfer or at the school.</p>
      ) : null}
      {how === 'transfer' ? (
        <form action={studentTransfer}>
          {hidden(sending)}
          {accounts.length > 1 ? (
            <>
              <div className="note">Your school collects these bills into {accounts.length} different accounts. Send a separate transfer to each one, and report each here.</div>
              <label htmlFor="pyc">Which account are you paying into?</label>
              <select id="pyc" name="account_id" value={account?.id ?? ''} onChange={(e) => setInto(e.target.value)}>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.label} — {money(a.left)} left ({a.bills})</option>)}
              </select>
            </>
          ) : account ? <input type="hidden" name="account_id" value={account.id} /> : null}
          <div className="hint" aria-live="polite" style={{ marginTop: 8 }}>
            {account ? <>Send {money(sending)} to: <b>{account.line}</b>{accounts.length > 1 ? <> ({account.label})</> : null}</> : 'Your school has not published its bank account here yet. Ask the school before sending money.'}
            {account && sending < amount ? <> · Only {money(account.left)} of your bills goes to this account, so this transfer is {money(sending)}.</> : null}
          </div>
          <div className="row">
            <div><label htmlFor="pyn">Depositor&apos;s name</label><input id="pyn" name="depositor" type="text" required /></div>
            <div><label htmlFor="pyr">Teller No. / Ref.</label><input id="pyr" name="teller" type="text" required /></div>
          </div>
          <div className="row">
            <div><label htmlFor="pyb">Depositor&apos;s bank</label><input id="pyb" name="bank" type="text" /></div>
            <div><label htmlFor="pyd">Payment date</label><input id="pyd" name="paid_on" type="date" defaultValue={today} /></div>
          </div>
          <p style={{ margin: '12px 0 0' }}><button className="btn">I have paid {money(sending)}</button></p>
        </form>
      ) : null}
    </>
  )
}
