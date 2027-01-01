import type { ReceiptDesign } from '@/lib/logo'
import { inkOn } from '@/lib/colour'

export type ReceiptData = { school: string; address: string; logo: string | null; number: string; date: string; student: string; admission?: string; room: string; paidBy: string; items: [string, string][]; total: string; cancelled?: string }

// One receipt, drawn the way the school designed it. The Receipt Design page shows a sample with it,
// and every real receipt uses it too, so what the school sees while designing is what gets printed.
export function ReceiptView({ d, r }: { d: ReceiptDesign; r: ReceiptData }) {
  const title = d.title.trim() || r.school
  const address = d.address.trim() || r.address
  const classic = d.style === 'classic'
  const ink = inkOn(d.accent)
  /* eslint-disable-next-line @next/next/no-img-element -- the school's own logo from its storage */
  const logo = d.logo && r.logo ? <img src={r.logo} alt="" style={{ width: 52, height: 52, objectFit: 'contain', background: '#fff', borderRadius: 8, padding: 2 }} /> : null
  const head = (
    <>
      {logo}
      <div style={{ fontSize: 20, fontWeight: 700 }}>{title}</div>
      {address ? <div style={{ fontSize: 13 }}>{address}</div> : null}
      <div style={{ marginTop: 6, fontWeight: 700, letterSpacing: 1 }}>PAYMENT RECEIPT</div>
    </>
  )
  return (
    <div className="rc" style={{ maxWidth: 520, padding: 0, overflow: 'hidden', position: 'relative', ...(classic ? { border: `3px double ${d.accent}` } : {}) }}>
      {classic
        ? <div style={{ padding: '18px 20px 10px', textAlign: 'center', color: '#111', borderBottom: `2px solid ${d.accent}`, display: 'grid', justifyItems: 'center', gap: 2 }}>{head}</div>
        : <div style={{ background: d.accent, color: ink, padding: '18px 20px', textAlign: 'center', display: 'grid', justifyItems: 'center', gap: 2, WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>{head}</div>}
      <div style={{ padding: 20 }}>
        {r.cancelled ? <p className="no" style={{ textAlign: 'center' }}>{r.cancelled}</p> : null}
        <div className="meta" style={{ margin: 0 }}>
          <div>Receipt No.: <b>{r.number}</b></div>
          <div>Date: <b>{r.date}</b></div>
          <div>Student: <b>{r.student}</b></div>
          {r.admission ? <div>Admission No.: <b>{r.admission}</b></div> : null}
          <div>Class: <b>{r.room}</b></div>
          <div>Paid by: <b>{r.paidBy}</b></div>
        </div>
        <div className="tw" style={{ marginTop: 12 }}>
          <table>
            <thead><tr><th>Paid for</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
            <tbody>
              {r.items.map(([name, amount], i) => <tr key={i}><td>{name}</td><td style={{ textAlign: 'right' }}>{amount}</td></tr>)}
              <tr><td><b>Total paid</b></td><td style={{ textAlign: 'right' }}><b>{r.total}</b></td></tr>
            </tbody>
          </table>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginTop: 18 }}>
          {d.signer.trim() ? <div style={{ borderTop: '1px solid #333', paddingTop: 2, fontSize: 13, minWidth: 150 }}>{d.signer}</div> : <span />}
          {d.stamp && !r.cancelled ? <div aria-label="Paid" style={{ border: `3px solid ${d.accent}`, color: d.accent, borderRadius: 8, padding: '2px 14px', fontWeight: 800, fontSize: 20, letterSpacing: 3, transform: 'rotate(-8deg)', opacity: 0.85 }}>PAID</div> : null}
        </div>
        <p className="hint" style={{ textAlign: 'center', margin: '14px 0 0', color: '#555' }}>{d.footer.trim() ? `${d.footer.trim()} ` : ''}Powered by Bloom Campus.</p>
      </div>
    </div>
  )
}
