import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { checkPayment, platformKey } from '@/lib/paystack'

// Paystack sends the payer back here. Nothing in the address is trusted: the payment is looked up by its
// reference and confirmed with Paystack itself before it is marked as paid.
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get('reference') ?? request.nextUrl.searchParams.get('trxref') ?? ''
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url))
  if (!reference) return go('/dashboard')
  const admin = createAdminClient()
  const { data: payment } = await admin.from('plan_payments').select('id, amount, status, method, schools ( slug )').eq('reference', reference).maybeSingle()
  const slug = (payment?.schools as unknown as { slug: string } | null)?.slug
  if (!payment || !slug || payment.method !== 'paystack') return go('/dashboard')
  const page = `/school/${slug}/billing`
  if (payment.status === 'paid') return go(`${page}?ok=${encodeURIComponent('Payment received. Thank you.')}`)
  const key = await platformKey()
  const result = key ? await checkPayment(key, reference) : { paid: false, kobo: 0, currency: '' }
  if (!result.paid || result.currency !== 'NGN' || result.kobo !== Math.round(Number(payment.amount) * 100)) {
    return go(`${page}?error=${encodeURIComponent('Paystack has not confirmed this payment. If you were charged, contact Bloom Campus with your reference.')}`)
  }
  await admin.from('plan_payments').update({ status: 'paid', decided_at: new Date().toISOString() }).eq('id', payment.id).eq('status', 'pending')
  return go(`${page}?ok=${encodeURIComponent('Payment received. Thank you.')}`)
}
