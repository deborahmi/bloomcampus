import 'server-only'

// Bloom Campus's own Paystack account, used for schools paying for their plan.
const API = 'https://api.paystack.co'

export function paystackReady() {
  return !!process.env.PAYSTACK_SECRET_KEY
}

async function call(path: string, init?: RequestInit) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' },
    cache: 'no-store',
  })
  return (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: Record<string, unknown> } | null
}

// Amounts go to Paystack in kobo. Returns the page to send the payer to.
export async function startPayment(input: { email: string; naira: number; reference: string; callbackUrl: string }) {
  const body = await call('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({ email: input.email, amount: Math.round(input.naira * 100), reference: input.reference, callback_url: input.callbackUrl, currency: 'NGN' }),
  })
  const url = body?.status ? (body.data?.authorization_url as string | undefined) : undefined
  return url ? { url } : { error: body?.message ?? 'Paystack did not answer.' }
}

// Asks Paystack directly whether a payment went through, and for how much.
export async function checkPayment(reference: string) {
  const body = await call(`/transaction/verify/${encodeURIComponent(reference)}`)
  return { paid: body?.status === true && body.data?.status === 'success', kobo: Number(body?.data?.amount ?? 0), currency: String(body?.data?.currency ?? '') }
}
