import { NextResponse, type NextRequest } from 'next/server'
import { confirmByReference } from '@/lib/paystack-confirm'

// Paystack sends the payer back here. Nothing in the address is trusted: the payment is looked up by its
// reference and confirmed with Paystack itself before it is marked as paid.
export async function GET(request: NextRequest) {
  const reference = request.nextUrl.searchParams.get('reference') ?? request.nextUrl.searchParams.get('trxref') ?? ''
  const go = (path: string, kind?: 'ok' | 'error', message?: string) => NextResponse.redirect(new URL(kind ? `${path}?${kind}=${encodeURIComponent(message ?? '')}` : path, request.url))
  if (!reference) return go('/dashboard')
  let r
  try { r = await confirmByReference(reference) } catch { return go('/dashboard') }
  if (r.kind === 'none' || !r.slug) return go('/dashboard')
  const good = r.state === 'paid' || r.state === 'already'
  if (r.kind === 'plan') return good ? go(`/school/${r.slug}/billing`, 'ok', 'Payment received. Thank you.') : go(`/school/${r.slug}/billing`, 'error', 'Paystack has not confirmed this payment. If you were charged, contact Bloom Campus with your reference.')
  const page = `/school/${r.slug}/pay2`
  if (good) return go(page, 'ok', 'Payment received. Thank you. Your receipt is in your payment history.')
  return go(page, 'error', r.state === 'no_receipt' ? 'Your payment went through, but the receipt could not be made. Please tell the school.' : 'Paystack has not confirmed this payment. If you were charged, show the school your Paystack receipt.')
}
