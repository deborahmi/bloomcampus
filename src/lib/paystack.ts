import 'server-only'
import { createAdminClient } from './supabase/admin'

// Bloom Campus's own Paystack account, used for schools paying for their plan.
const API = 'https://api.paystack.co'

// The key the owner saved in the owner portal, or one set on the server. It never leaves the server.
export async function platformKey(): Promise<string | null> {
  try {
    const { data } = await createAdminClient().from('platform_secrets').select('paystack_secret').maybeSingle()
    if (data?.paystack_secret) return data.paystack_secret
  } catch { /* fall through to the server setting */ }
  return process.env.PAYSTACK_SECRET_KEY || null
}

// A school's own Paystack key, for parents paying fees to that school.
export async function schoolKey(schoolId: string): Promise<string | null> {
  try {
    const { data } = await createAdminClient().from('school_secrets').select('paystack_secret').eq('school_id', schoolId).maybeSingle()
    return data?.paystack_secret || null
  } catch {
    return null
  }
}

// Safe to show on screen: which kind of key it is and its last four characters.
export function describeKey(key: string | null) {
  if (!key) return null
  return { mode: key.startsWith('sk_live_') ? 'Live' : 'Test', ending: key.slice(-4) }
}

async function call(key: string, path: string, init?: RequestInit) {
  try {
    const res = await fetch(`${API}${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, cache: 'no-store' })
    return { http: res.status, body: (await res.json().catch(() => null)) as { status?: boolean; message?: string; data?: Record<string, unknown> } | null }
  } catch {
    return { http: 0, body: null }
  }
}

// Asks Paystack whether it accepts this key, before the key is saved.
export async function keyWorks(key: string): Promise<{ ok: boolean; reason?: string }> {
  const { http, body } = await call(key, '/transaction?perPage=1')
  if (http === 0) return { ok: false, reason: 'Paystack could not be reached. Try again in a moment.' }
  return body?.status ? { ok: true } : { ok: false, reason: body?.message ?? 'Paystack did not accept that key.' }
}

// Amounts go to Paystack in kobo. Returns the page to send the payer to.
export async function startPayment(key: string, input: { email: string; naira: number; reference: string; callbackUrl: string }) {
  const { body } = await call(key, '/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({ email: input.email, amount: Math.round(input.naira * 100), reference: input.reference, callback_url: input.callbackUrl, currency: 'NGN' }),
  })
  const url = body?.status ? (body.data?.authorization_url as string | undefined) : undefined
  return url ? { url } : { error: body?.message ?? 'Paystack did not answer.' }
}

// Asks Paystack directly whether a payment went through, and for how much.
export async function checkPayment(key: string, reference: string) {
  const { body } = await call(key, `/transaction/verify/${encodeURIComponent(reference)}`)
  return { paid: body?.status === true && body.data?.status === 'success', kobo: Number(body?.data?.amount ?? 0), currency: String(body?.data?.currency ?? '') }
}
