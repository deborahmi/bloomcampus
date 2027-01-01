'use server'

import { naira } from '@/lib/plans'
import { notify } from '@/lib/notify'
import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { billingState } from '@/lib/billing'
import { RATE } from '@/lib/plans'
import { createAdminClient } from '@/lib/supabase/admin'
import { platformKey, startPayment } from '@/lib/paystack'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, error?: string, ok?: string): never {
  const q = error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''
  redirect(`/school/${slug}/billing${q}`)
}

// Works out what is being paid for. The amount always comes from the server, never from the form.
async function order(fd: FormData) {
  const slug = t(fd, 'slug')
  const ctx = await getSchool(slug)
  if (!ctx.canAdmin) back(slug, 'Only the school admin can pay for the plan.')
  const bill = await billingState(ctx.supabase, ctx.school)
  if (!bill.term) back(slug, 'Set the current term first, under Academics, then Academic Terms.')
  if (bill.left < 1) back(slug, 'Every active student is already paid for this term.')
  const count = Math.floor(Number(t(fd, 'count')))
  if (!(count >= 1 && count <= bill.left)) back(slug, `Enter a number of students from 1 to ${bill.left}.`)
  let admin
  try {
    admin = createAdminClient()
  } catch {
    back(slug, 'Payments cannot be recorded yet: the server is missing its secret key.')
  }
  return { slug, ctx, admin, count, amount: count * bill.rate, row: { school_id: ctx.school.id, term_id: bill.term.id, students: count, rate: bill.rate, amount: count * bill.rate, created_by: ctx.userId } }
}

export async function payByTransfer(fd: FormData) {
  const { slug, ctx, admin, row } = await order(fd)
  const depositor = t(fd, 'depositor')
  const teller = t(fd, 'teller')
  if (!depositor || !teller) back(slug, 'Enter the depositor’s name and the teller number or reference.')
  const { error } = await admin.from('plan_payments').insert({
    ...row, method: 'transfer', status: 'pending', reference: `${slug}:${teller}`, depositor, depositor_bank: t(fd, 'bank') || null, paid_on: t(fd, 'paid_on') || null,
  })
  if (error) back(slug, error.code === '23505' ? 'That teller number or reference has already been sent in.' : 'The payment could not be recorded. Please try again.')
  await notify({ roles: ['owner'], title: `Review payment from ${ctx.school.name}`, body: `A bank transfer of ${naira(row.amount)} for ${row.students} students is waiting to be confirmed.`, go: 'spay' })
  back(slug, undefined, 'Thank you. Bloom Campus will check the transfer and confirm it here.')
}

export async function payWithPaystack(fd: FormData) {
  const { slug, ctx, admin, amount, row } = await order(fd)
  const key = await platformKey()
  if (!key) back(slug, 'Paying with Paystack is not switched on yet. Please pay by bank transfer for now.')
  if (!ctx.email) back(slug, 'Your account has no email address, which Paystack needs. Please pay by bank transfer.')
  const reference = `bc-${randomUUID()}`
  const { error } = await admin.from('plan_payments').insert({ ...row, method: 'paystack', status: 'pending', reference })
  if (error) back(slug, 'The payment could not be started. Please try again.')
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`
  const started = await startPayment(key, { email: ctx.email, naira: amount, reference, callbackUrl: `${origin}/api/paystack/callback` })
  if ('error' in started) {
    await admin.from('plan_payments').delete().eq('reference', reference)
    back(slug, `Paystack could not start the payment: ${started.error}`)
  }
  redirect(started.url)
}

export async function switchPlan(fd: FormData) {
  const slug = t(fd, 'slug')
  const { school, canAdmin } = await getSchool(slug)
  const plan = t(fd, 'plan')
  if (!canAdmin) back(slug, 'Only the school admin can change the plan.')
  if (!(plan in RATE)) back(slug, 'Choose a plan.')
  let admin
  try {
    admin = createAdminClient()
  } catch {
    back(slug, 'The plan cannot be changed yet: the server is missing its secret key.')
  }
  const { error } = await admin.from('schools').update({ plan }).eq('id', school.id)
  if (!error) await notify({ roles: ['owner'], title: 'School changed plan', body: `${school.name} moved to the ${plan} plan.`, go: 'schools' })
  back(slug, error ? 'The plan could not be changed. Please try again.' : undefined, error ? undefined : 'Your plan has been changed.')
}
