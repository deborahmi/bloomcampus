import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { naira } from '@/lib/plans'

const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }

export default async function MyReceipts({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>Receipts</h2><div className="card">This page is for students and their parents.</div></>)
  const { data: rows } = await supabase.from('payments').select('id, amount, method, status, paid_at, receipts ( number )').eq('student_id', me.id).in('status', ['success', 'voided']).order('paid_at', { ascending: false })
  return (
    <>
      <h2>Receipts</h2>
      <div className="card">
        <div className="tw">
          <table>
            <thead><tr><th>Date</th><th>Receipt</th><th>Amount</th><th>Paid by</th><th></th></tr></thead>
            <tbody>
              {(rows ?? []).map((p) => {
                const receipt = p.receipts as unknown as { number: string }[] | { number: string } | null
                const number = (Array.isArray(receipt) ? receipt[0]?.number : receipt?.number) ?? 'Receipt'
                return (
                  <tr key={p.id}>
                    <td>{p.paid_at.slice(0, 10)}</td>
                    <td>{number}{p.status === 'voided' ? <span className="no"> (cancelled)</span> : null}</td>
                    <td>{naira(p.amount)}</td>
                    <td>{METHOD[p.method] ?? p.method}</td>
                    <td><Link href={`/school/${slug}/receipt/${p.id}`}>Open · print</Link></td>
                  </tr>
                )
              })}
              {!rows?.length ? <tr><td colSpan={5} className="hint">No receipts yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
