'use client'

import { useState } from 'react'
import { payByTransfer, payWithPaystack } from './actions'

export function PayBox({ slug, left, rate, bank, today }: { slug: string; left: number; rate: number; bank: string; today: string }) {
  const [count, setCount] = useState(left)
  const amount = `₦${(Math.max(0, count) * rate).toLocaleString('en-NG')}`
  return (
    <>
      <div className="row">
        <div>
          <label htmlFor="sbC">Number of students you are paying for</label>
          <input id="sbC" type="number" min={1} max={left} value={count || ''} onChange={(e) => setCount(Math.min(left, Math.max(0, Math.floor(Number(e.target.value) || 0))))} />
        </div>
        <div>
          <label>Amount</label>
          <div aria-live="polite" style={{ fontWeight: 700, fontSize: 18 }}>{amount}</div>
        </div>
      </div>
      <p className="hint">₦{rate.toLocaleString('en-NG')} per student for the term (124 days).</p>
      <form action={payWithPaystack}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="count" value={count} />
        <p><button className="btn">Pay with Paystack</button></p>
      </form>
      <form action={payByTransfer} className="card" style={{ marginBottom: 0 }}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="count" value={count} />
        <b>Or pay by bank transfer</b>
        <div className="hint">{bank ? <>Send to: <b>{bank}</b></> : 'Bloom Campus has not published its bank details yet. Please ask before sending money.'}</div>
        <div className="row">
          <div><label htmlFor="sbN">Depositor&apos;s name</label><input id="sbN" name="depositor" type="text" required /></div>
          <div><label htmlFor="sbR">Teller No. / Ref.</label><input id="sbR" name="teller" type="text" required /></div>
        </div>
        <div className="row">
          <div><label htmlFor="sbB">Depositor&apos;s bank</label><input id="sbB" name="bank" type="text" /></div>
          <div><label htmlFor="sbD">Payment date</label><input id="sbD" name="paid_on" type="date" defaultValue={today} /></div>
        </div>
        <p style={{ margin: '12px 0 0' }}><button className="btn g">I have paid</button></p>
      </form>
    </>
  )
}
