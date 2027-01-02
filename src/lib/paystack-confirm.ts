import 'server-only'
import { createAdminClient } from './supabase/admin'
import { checkPayment, platformKey, schoolKey } from './paystack'
import { notify } from './notify'

export type Confirmed = { kind: 'plan' | 'fee' | 'none'; slug: string | null; state: 'paid' | 'already' | 'unconfirmed' | 'no_receipt'; key: string | null }

// Confirms one Paystack payment by its reference, whoever asks: the payer's browser coming back, or Paystack's
// own message. Nothing the caller says is trusted. The payment is looked up here and checked with Paystack
// itself, for the right amount, before anything is marked as paid. Asking twice does no harm.
export async function confirmByReference(reference: string): Promise<Confirmed> {
  const admin = createAdminClient()
  const { data: plan } = await admin.from('plan_payments').select('id, amount, status, method, schools ( slug, name )').eq('reference', reference).maybeSingle()
  if (plan) {
    const school = plan.schools as unknown as { slug: string; name: string } | null
    const key = await platformKey()
    if (!school || plan.method !== 'paystack') return { kind: 'none', slug: null, state: 'unconfirmed', key }
    if (plan.status === 'paid') return { kind: 'plan', slug: school.slug, state: 'already', key }
    const result = key ? await checkPayment(key, reference) : { paid: false, kobo: 0, currency: '' }
    if (plan.status !== 'pending' || !result.paid || result.currency !== 'NGN' || result.kobo !== Math.round(Number(plan.amount) * 100)) return { kind: 'plan', slug: school.slug, state: 'unconfirmed', key }
    const { data: done } = await admin.from('plan_payments').update({ status: 'paid', decided_at: new Date().toISOString() }).eq('id', plan.id).eq('status', 'pending').select('id')
    if (done?.length) await notify({ roles: ['owner'], title: `Payment received from ${school.name}`, body: `₦${Math.round(Number(plan.amount)).toLocaleString('en-NG')} by Paystack for its plan.`, go: 'spay' })
    return { kind: 'plan', slug: school.slug, state: 'paid', key }
  }
  // A parent paying school fees: the money went to the school's own Paystack account, so it is checked with the school's key.
  const { data: fee } = await admin.from('payments').select('id, amount, status, method, school_id, student_id, schools ( slug )').eq('reference', reference).eq('method', 'paystack').maybeSingle()
  const slug = (fee?.schools as unknown as { slug: string } | null)?.slug ?? null
  if (!fee || !slug) return { kind: 'none', slug: null, state: 'unconfirmed', key: null }
  const key = await schoolKey(fee.school_id)
  if (fee.status === 'success') return { kind: 'fee', slug, state: 'already', key }
  const result = key ? await checkPayment(key, reference) : { paid: false, kobo: 0, currency: '' }
  if (fee.status !== 'pending_review' || !result.paid || result.currency !== 'NGN' || result.kobo !== Math.round(Number(fee.amount) * 100)) return { kind: 'fee', slug, state: 'unconfirmed', key }
  const { data: number, error } = await admin.rpc('confirm_payment', { p_payment: fee.id })
  if (error) return { kind: 'fee', slug, state: 'no_receipt', key }
  const amount = `₦${Math.round(Number(fee.amount)).toLocaleString('en-NG')}`
  const { data: payer } = await admin.from('students').select('user_id').eq('id', fee.student_id).maybeSingle()
  await notify(
    { school: fee.school_id, roles: ['student'], users: [payer?.user_id], title: 'Payment received', body: `${amount} by Paystack. Receipt ${number ?? ''} is ready.`, go: 'srcpt' },
    { school: fee.school_id, roles: ['admin', 'accountant'], title: 'Paystack payment', body: `${amount} received. Receipt ${number ?? ''}.`, go: 'feestat' },
  )
  return { kind: 'fee', slug, state: 'paid', key }
}
