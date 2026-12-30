import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { naira } from '@/lib/plans'
import { PrintButton } from '@/components/print-button'

type Props = { params: Promise<{ slug: string; id: string }> }
const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }

export default async function Receipt({ params }: Props) {
  const { slug, id } = await params
  const { supabase, school, canFinance } = await getSchool(slug)
  const { data: p } = await supabase.from('payments').select('id, amount, method, status, reference, note, paid_at, student_id').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!p) redirect(`/school/${slug}`)
  const [{ data: receipt }, { data: shares }, { data: student }, { data: prof }] = await Promise.all([
    supabase.from('receipts').select('number, is_void, void_reason').eq('payment_id', p.id).maybeSingle(),
    supabase.from('payment_allocations').select('amount, bills ( name )').eq('payment_id', p.id),
    supabase.from('students').select('surname, first_name, admission_no, classroom_id').eq('id', p.student_id).maybeSingle(),
    supabase.from('schools').select('profile').eq('id', school.id).maybeSingle(),
  ])
  const { data: room } = student ? await supabase.from('classrooms').select('name').eq('id', student.classroom_id).maybeSingle() : { data: null }
  const profile = (prof?.profile ?? {}) as Record<string, unknown>
  const text = (k: string) => (typeof profile[k] === 'string' ? (profile[k] as string) : '')
  const c1 = text('c1') || '#0a78c2'
  const c2 = text('c2') || '#15b3a5'
  if (p.status === 'pending_review' || p.status === 'rejected') redirect(`/school/${slug}`)
  const cancelled = p.status !== 'success' || receipt?.is_void
  return (
    <>
      <div className="noprint">
        <h2>Receipt</h2>
        <p>{canFinance ? <Link href={`/school/${slug}/inv?student=${p.student_id}`}>← Back to the student’s invoice</Link> : <Link href={`/school/${slug}/srcpt`}>← All my receipts</Link>}</p>
        <p><PrintButton /></p>
      </div>
      <div className="rc" style={{ maxWidth: 520, padding: 0, overflow: 'hidden' }}>
        <div style={{ background: `linear-gradient(135deg, ${c1}, ${c2})`, color: '#fff', padding: '18px 20px', textAlign: 'center' }}>
          <div style={{ fontSize: 20, fontWeight: 700 }}>{school.name}</div>
          {text('loc') ? <div style={{ fontSize: 13 }}>{text('loc')}</div> : null}
          <div style={{ marginTop: 6, fontWeight: 700 }}>PAYMENT RECEIPT</div>
        </div>
        <div style={{ padding: 20 }}>
          {cancelled ? <p className="no" style={{ textAlign: 'center' }}>CANCELLED{receipt?.void_reason ? `: ${receipt.void_reason}` : ''}</p> : null}
          <div className="meta" style={{ margin: 0 }}>
            <div>Receipt No.: <b>{receipt?.number ?? '—'}</b></div>
            <div>Date: <b>{p.paid_at.slice(0, 10)}</b></div>
            <div>Student: <b>{student ? `${student.first_name} ${student.surname}` : '—'}</b></div>
            <div>Admission No.: <b>{student?.admission_no ?? '—'}</b></div>
            <div>Class: <b>{room?.name ?? '—'}</b></div>
            <div>Paid by: <b>{METHOD[p.method] ?? p.method}</b>{p.reference ? ` · Ref ${p.reference}` : ''}</div>
          </div>
          <div className="tw" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr><th>Paid for</th><th style={{ textAlign: 'right' }}>Amount</th></tr>
              </thead>
              <tbody>
                {(shares ?? []).map((s, i) => (
                  <tr key={i}>
                    <td>{(s.bills as unknown as { name: string } | null)?.name ?? 'Bill'}</td>
                    <td style={{ textAlign: 'right' }}>{naira(s.amount)}</td>
                  </tr>
                ))}
                <tr><td><b>Total paid</b></td><td style={{ textAlign: 'right' }}><b>{naira(p.amount)}</b></td></tr>
              </tbody>
            </table>
          </div>
          <p className="hint" style={{ textAlign: 'center', margin: '14px 0 0' }}>Thank you. Powered by Bloom Campus.</p>
        </div>
      </div>
    </>
  )
}
