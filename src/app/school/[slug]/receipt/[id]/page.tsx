import { fullAddress } from '@/lib/colour'
import { logoUrl, receiptDesign } from '@/lib/logo'
import { ReceiptView } from '@/components/receipt-view'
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
  if (p.status === 'pending_review' || p.status === 'rejected') redirect(`/school/${slug}`)
  const cancelled = p.status !== 'success' || receipt?.is_void
  return (
    <>
      <div className="noprint">
        <h2>Receipt</h2>
        <p>{canFinance ? <Link href={`/school/${slug}/inv?student=${p.student_id}`}>← Back to the student’s invoice</Link> : <Link href={`/school/${slug}/srcpt`}>← All my receipts</Link>}</p>
        <p><PrintButton /></p>
      </div>
      <ReceiptView
        d={receiptDesign(profile)}
        r={{
          school: school.name, address: fullAddress(profile), logo: logoUrl(profile), number: receipt?.number ?? '—', date: p.paid_at.slice(0, 10),
          student: student ? `${student.first_name} ${student.surname}` : '—', admission: student?.admission_no ?? undefined, room: room?.name ?? '—',
          paidBy: `${METHOD[p.method] ?? p.method}${p.reference ? ` · Ref ${p.reference}` : ''}`,
          items: (shares ?? []).map((s) => [(s.bills as unknown as { name: string } | null)?.name ?? 'Bill', naira(s.amount)] as [string, string]), total: naira(p.amount),
          cancelled: cancelled ? `CANCELLED${receipt?.void_reason ? `: ${receipt.void_reason}` : ''}` : undefined,
        }}
      />
    </>
  )
}
