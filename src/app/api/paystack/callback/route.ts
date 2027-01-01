import { notify } from '@/lib/notify'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkPayment, platformKey, schoolKey } from '@/lib/paystack'

// Paystack sends the payer back here. Nothing in the address is trusted: the payment is looked up by its
// reference and confirmed with Paystack itself before it is marked as paid.
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get('reference') ?? request.nextUrl.searchParams.get('trxref') ?? ''
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url))
  if (!reference) return go('/dashboard')
  const admin = createAdminClient()
  const { data: payment } = await admin.from('plan_payments').select('id, amount, status, method, schools ( slug )').eq('reference', reference).maybeSingle()
  const slug = (payment?.schools as unknown as { slug: string } | null)?.slug
  if (!payment) return schoolFee(reference, go)
  if (!slug || payment.method !== 'paystack') return go('/dashboard')
  const page = `/school/${slug}/billing`
  if (payment.status === 'paid') return go(`${page}?ok=${encodeURIComponent('Payment received. Thank you.')}`)
  const key = await platformKey()
  const result = key ? await checkPayment(key, reference) : { paid: false, kobo: 0, currency: '' }
  if (!result.paid || result.currency !== 'NGN' || result.kobo !== Math.round(Number(payment.amount) * 100)) {
    return go(`${page}?error=${encodeURIComponent('Paystack has not confirmed this payment. If you were charged, contact Bloom Campus with your reference.')}`)
  }
  await admin.from('plan_payments').update({ status: 'paid', decided_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
  await notify({ roles: ['owner'], title: 'Payment received', body: `₦${Math.round(Number(payment.amount)).toLocaleString('en-NG')} by Paystack for a school plan.`, go: 'spay' })
  return go(`${page}?ok=${encodeURIComponent('Payment received. Thank you.')}`)
}

// A parent paying school fees: the money went to the school's own Paystack account, so it is checked with the school's key.
async function schoolFee(reference: string, go: (path: string) => NextResponse) {
  const admin = createAdminClient()
  const { data: fee } = await admin.from('payments').select('id, amount, status, method, school_id, schools ( slug )').eq('reference', reference).eq('method', 'paystack').maybeSingle()
  const slug = (fee?.schools as unknown as { slug: string } | null)?.slug
  if (!fee || !slug) return go('/dashboard')
  const page = `/school/${slug}/pay2`
  const thanks = `${page}?ok=${encodeURIComponent('Payment received. Thank you. Your receipt is in your payment history.')}`
  if (fee.status === 'success') return go(thanks)
  const key = await schoolKey(fee.school_id)
  const result = key ? await checkPayment(key, reference) : { paid: false, kobo: 0, currency: '' }
  if (fee.status !== 'pending_review' || !result.paid || result.currency !== 'NGN' || result.kobo !== Math.round(Number(fee.amount) * 100)) {
    return go(`${page}?error=${encodeURIComponent('Paystack has not confirmed this payment. If you were charged, show the school your Paystack receipt.')}`)
  }
  const { error } = await admin.rpc('confirm_payment', { p_payment: fee.id })
  return go(error ? `${page}?error=${encodeURIComponent('Your payment went through, but the receipt could not be made. Please tell the school.')}` : thanks)
}
