import { getSchool } from '@/lib/school'
import { fullAddress } from '@/lib/colour'
import { logoUrl, receiptDesign } from '@/lib/logo'
import { Notice } from '../notice'
import { DesignForm } from './design-form'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function ReceiptDesignPage({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin, canFinance } = await getSchool(slug)
  if (!canAdmin && !canFinance) return (<><h2>Receipt Design</h2><div className="card">Only the school admin and accountant/bursar can see the receipt design.</div></>)
  const { data } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const sample = { school: school.name, address: fullAddress(data?.profile), logo: logoUrl(data?.profile), number: 'RCP-0006', date: new Date().toISOString().slice(0, 10), student: 'Sample Student', admission: '0001', room: 'JSS 2', paidBy: 'Bank transfer · Ref REF-123', items: [['Tuition', '₦80,000'], ['Textbooks', '₦25,000']] as [string, string][], total: '₦105,000' }
  return (
    <>
      <h2>Receipt Design</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Choose how your receipts look. The sample changes as you type, and every receipt uses the design once you save it.</div>
      <DesignForm slug={slug} start={receiptDesign(data?.profile)} sample={sample} canEdit={canAdmin} hasLogo={!!logoUrl(data?.profile)} />
    </>
  )
}
