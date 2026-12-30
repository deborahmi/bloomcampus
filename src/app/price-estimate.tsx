'use client'

import { useState } from 'react'

export function PriceEstimate({ plans }: { plans: { name: string; price: number }[] }) {
  const [count, setCount] = useState(300)
  return (
    <div className="card lp-est">
      <div className="row">
        <div>
          <label htmlFor="lpn">How many students or pupils?</label>
          <input id="lpn" type="number" min={1} value={count || ''} onChange={(e) => setCount(Math.max(0, Number(e.target.value) || 0))} />
        </div>
        <div className="hint" style={{ paddingBottom: 8 }} aria-live="polite">
          {plans.map((p) => (
            <div key={p.name}>
              {p.name}: <b>₦{(count * p.price).toLocaleString('en-NG')}</b> per term
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
