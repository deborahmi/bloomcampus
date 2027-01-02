import { createHmac, timingSafeEqual } from 'node:crypto'
import { confirmByReference } from '@/lib/paystack-confirm'

// Paystack calls this address itself when a payment succeeds, so a payment is confirmed even if the payer
// closes the page before coming back to the site.
// The message is only a hint: the payment is always looked up and checked with Paystack before it counts.
// When Paystack signs the message with the account's secret key, a wrong signature is turned away.
export async function POST(request: Request) {
  const raw = await request.text()
  let event: { event?: unknown; data?: { reference?: unknown } } | null = null
  try { event = JSON.parse(raw) } catch { /* not a Paystack message */ }
  const reference = typeof event?.data?.reference === 'string' ? event.data.reference : ''
  // Anything that is not a successful charge is acknowledged and ignored, so Paystack does not keep resending it.
  if (event?.event !== 'charge.success' || !/^[\w.:=-]{6,120}$/.test(reference)) return new Response('ignored', { status: 200 })
  try {
    const r = await confirmByReference(reference)
    const signature = request.headers.get('x-paystack-signature')
    if (signature && r.key) {
      const expected = createHmac('sha512', r.key).update(raw).digest('hex')
      const a = Buffer.from(expected)
      const b = Buffer.from(signature.trim().toLowerCase())
      // confirmByReference has already asked Paystack directly, so a bad signature cannot have marked anything
      // paid that Paystack did not confirm; it is still reported back as refused.
      if (a.length !== b.length || !timingSafeEqual(a, b)) return new Response('bad signature', { status: 401 })
    }
    return new Response('ok', { status: 200 })
  } catch {
    // A problem on our side: Paystack is told to try again later.
    return new Response('try again', { status: 500 })
  }
}
