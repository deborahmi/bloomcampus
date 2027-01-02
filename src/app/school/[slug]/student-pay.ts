'use server'

import { FEATURE_MIN, planAllows } from '@/lib/plan-features'
import { naira } from '@/lib/plans'
import { FINANCE, notify } from '@/lib/notify'
import { randomUUID } from 'node:crypto'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { autoAllocate, ledger } from '@/lib/fees'
import { termFees } from '@/lib/fees-data'
import { createAdminClient } from '@/lib/supabase/admin'
import { ACCOUNT_COLUMNS, accountFor, type Account } from '@/lib/bank'
import { schoolKey, startPayment } from '@/lib/paystack'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, term: string, error?: string, ok?: string): never {
  redirect(`/school/${slug}/pay2?term=${term}${error ? `&error=${encodeURIComponent(error)}` : ok ? `&ok=${encodeURIComponent(ok)}` : ''}`)
}

// Works out what the signed-in student is paying. The student, the bills and the amounts all come from
// the server's own records, never from the form, so nobody can pay less than a bill or for someone else.
// For a bank transfer, `intoAccount` keeps the money to the bills that are paid into that one account.
async function order(fd: FormData, intoAccount = false) {
  const slug = t(fd, 'slug')
  const term = t(fd, 'term_id')
  const ctx = await getSchool(slug)
  if (!planAllows(ctx.school.plan, FEATURE_MIN.onlinePay)) back(slug, term, 'Online payment is not available at your school. Please pay at the school office.')
  const { data: me } = await ctx.supabase.from('students').select('id').eq('school_id', ctx.school.id).eq('user_id', ctx.userId).maybeSingle()
  if (!me) back(slug, term, 'Only a student’s own sign-in can pay here.')
  const { students, bills, paid } = await termFees(ctx.supabase, ctx.school.id, term)
  const pupil = students.find((s) => s.id === me.id)
  if (!pupil) back(slug, term, 'Your record is not active. Please contact the school.')
  const book = ledger(pupil, bills, paid)
  const amount = Math.round(Number(t(fd, 'amount')) * 100) / 100
  if (!(amount > 0)) back(slug, term, 'Enter the amount you are paying.')
  let lines = book.lines
  let accountId: string | null = null
  if (intoAccount) {
    const { data: banks } = await ctx.supabase.from('school_bank_accounts').select(ACCOUNT_COLUMNS).eq('school_id', ctx.school.id)
    const accounts = (banks ?? []) as Account[]
    const chosen = accounts.find((a) => a.id === t(fd, 'account_id')) ?? (accounts.length === 1 ? accounts[0] : null)
    if (accounts.length && !chosen) back(slug, term, 'Choose the account you sent the money to.')
    if (chosen) {
      accountId = chosen.id
      lines = book.lines.filter((l) => accountFor(l.bill.account_id, accounts)?.id === chosen.id)
    }
  }
  const left = lines.reduce((n, l) => n + l.left, 0)
  const shares = autoAllocate(lines, amount)
  if (!shares) back(slug, term, accountId && left < book.left ? `Only ₦${left.toLocaleString('en-NG')} of your bills is paid into that account. Send the rest to the other account as a separate transfer.` : `That is more than you have left to pay this term (₦${book.left.toLocaleString('en-NG')}).`)
  let admin
  try {
    admin = createAdminClient()
  } catch {
    back(slug, term, 'Online payment is not available yet. Please pay at the school.')
  }
  return { slug, term, ctx, admin, amount, shares, studentId: me.id, accountId }
}

async function saveWaiting(o: Awaited<ReturnType<typeof order>>, row: { method: string; reference: string; note: string | null; paid_at?: string }) {
  const { data: payment, error } = await o.admin
    .from('payments')
    .insert({ school_id: o.ctx.school.id, student_id: o.studentId, amount: o.amount, status: 'pending_review', recorded_by: o.ctx.userId, account_id: o.accountId, ...row })
    .select('id')
    .single()
  if (error || !payment) back(o.slug, o.term, 'The payment could not be started. Please try again.')
  const shares = await o.admin.from('payment_allocations').insert(o.shares.map((s) => ({ payment_id: payment.id, bill_id: s.bill_id, school_id: o.ctx.school.id, amount: s.amount })))
  if (shares.error) {
    await o.admin.from('payments').delete().eq('id', payment.id)
    back(o.slug, o.term, 'The payment could not be started. Please try again.')
  }
  return payment.id as string
}

export async function studentTransfer(fd: FormData) {
  const o = await order(fd, true)
  const depositor = t(fd, 'depositor')
  const teller = t(fd, 'teller')
  if (!depositor || !teller) back(o.slug, o.term, 'Enter the depositor’s name and the teller number or reference.')
  const day = t(fd, 'paid_on')
  await saveWaiting(o, { method: 'bank_transfer', reference: teller, note: `Depositor: ${depositor}${t(fd, 'bank') ? ` · Bank: ${t(fd, 'bank')}` : ''}`, ...(/^\d{4}-\d{2}-\d{2}$/.test(day) ? { paid_at: `${day}T12:00:00Z` } : {}) })
  await notify({ school: o.ctx.school.id, roles: FINANCE, title: 'Bank transfer to validate', body: `${naira(o.amount)} is waiting to be checked.`, go: 'feestat' })
  back(o.slug, o.term, undefined, 'Thank you. The school will check your transfer and your receipt will appear here.')
}

export async function studentPaystack(fd: FormData) {
  const o = await order(fd)
  const key = await schoolKey(o.ctx.school.id)
  if (!key) back(o.slug, o.term, 'Your school has not switched on online payment yet. Please pay by bank transfer or at the school.')
  const email = t(fd, 'email').toLowerCase()
  if (!/^\S+@\S+\.\S+$/.test(email)) back(o.slug, o.term, 'Enter an email address for the Paystack receipt.')
  const reference = `bcf-${randomUUID()}`
  const id = await saveWaiting(o, { method: 'paystack', reference, note: null })
  const h = await headers()
  const started = await startPayment(key, { email, naira: o.amount, reference, callbackUrl: `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}/api/paystack/callback` })
  if ('error' in started) {
    await o.admin.from('payments').delete().eq('id', id)
    back(o.slug, o.term, `Paystack could not start the payment: ${started.error}`)
  }
  redirect(started.url)
}
