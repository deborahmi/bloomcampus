'use server'

import { naira } from '@/lib/plans'
import { notify } from '@/lib/notify'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { autoAllocate, ledger, RULES } from '@/lib/fees'
import { termFees } from '@/lib/fees-data'
import { readBank } from '@/lib/bank'
import { keyWorks } from '@/lib/paystack'
import { createAdminClient } from '@/lib/supabase/admin'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const denied = 'Only the school admin or accountant can do that.'

// ---------- bills ----------
export async function saveBill(fd: FormData) {
  const slug = t(fd, 'slug')
  const term = t(fd, 'term_id')
  const page = `bills?term=${term}`
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name')
  const amount = Number(t(fd, 'amount'))
  const both = school.boarding_mode === 'both'
  const boarders = both ? t(fd, 'amount_boarding') : ''
  if (!name || !(amount >= 0) || t(fd, 'amount') === '') back(slug, page, 'Enter the bill’s name and amount.')
  if (boarders !== '' && !(Number(boarders) >= 0)) back(slug, page, 'The boarders’ amount must be a number.')
  const row = {
    school_id: school.id, term_id: term, name, amount, amount_boarding: boarders === '' ? null : Number(boarders), compulsory: t(fd, 'compulsory') !== 'no', is_hostel: school.boarding_mode !== 'day' && fd.get('is_hostel') === 'on',
    classroom_id: t(fd, 'classroom_id') || null, applies_to: both && ['day', 'boarding'].includes(t(fd, 'applies_to')) ? t(fd, 'applies_to') : 'all', due_on: t(fd, 'due_on') || null, account_id: t(fd, 'account_id') || null,
  }
  const id = t(fd, 'id')
  const { error, data } = id ? await supabase.from('bills').update(row).eq('school_id', school.id).eq('id', id).select('id') : await supabase.from('bills').insert(row).select('id')
  if (!id && !error && data?.length) await notify({ school: school.id, roles: ['student'], classroom: row.classroom_id, title: 'New bill added', body: `${name}: ${naira(amount)}${row.due_on ? `, due ${row.due_on}` : ''}`, go: 'pay2' })
  back(slug, page, error || !data?.length ? denied : undefined)
}

export async function deleteBill(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = `bills?term=${t(fd, 'term_id')}`
  const { supabase, school } = await getSchool(slug)
  const { count } = await supabase.from('payment_allocations').select('bill_id', { count: 'exact', head: true }).eq('bill_id', t(fd, 'id'))
  if (count) back(slug, page, 'Money has already been paid towards this bill, so it cannot be deleted.')
  const { error, data } = await supabase.from('bills').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, page, error || !data?.length ? denied : undefined)
}

export async function copyBills(fd: FormData) {
  const slug = t(fd, 'slug')
  const term = t(fd, 'term_id')
  const page = `bills?term=${term}`
  const { supabase, school } = await getSchool(slug)
  const { data: terms } = await supabase.from('terms').select('id, session_year, term_no').eq('school_id', school.id).order('session_year').order('term_no')
  const at = (terms ?? []).findIndex((x) => x.id === term)
  if (at < 1) back(slug, page, 'There is no earlier term to copy bills from.')
  const { data: old } = await supabase.from('bills').select('name, classroom_id, applies_to, amount, amount_boarding, compulsory, is_hostel, account_id').eq('school_id', school.id).eq('term_id', terms![at - 1].id).is('student_id', null)
  const { data: have } = await supabase.from('bills').select('name, classroom_id').eq('school_id', school.id).eq('term_id', term)
  const exists = new Set((have ?? []).map((b) => `${b.name}|${b.classroom_id ?? ''}`))
  const fresh = (old ?? []).filter((b) => !exists.has(`${b.name}|${b.classroom_id ?? ''}`))
  if (!fresh.length) back(slug, page, old?.length ? 'Those bills are already in this term.' : 'The previous term has no bills to copy.')
  const { error } = await supabase.from('bills').insert(fresh.map((b) => ({ ...b, school_id: school.id, term_id: term })))
  back(slug, page, error ? denied : undefined, error ? undefined : `${fresh.length} bill(s) copied. Set their due dates.`)
}

// ---------- payments ----------
export async function recordPayment(fd: FormData) {
  const slug = t(fd, 'slug')
  const term = t(fd, 'term_id')
  const student = t(fd, 'student_id')
  const page = `inv?term=${term}&student=${student}`
  const { supabase, school } = await getSchool(slug)
  const amount = Math.round(Number(t(fd, 'amount')) * 100) / 100
  const method = t(fd, 'method')
  if (!(amount > 0)) back(slug, page, 'Enter the amount received.')
  if (!['cash', 'pos', 'bank_transfer'].includes(method)) back(slug, page, 'Choose how the money was paid.')
  const { students, bills, paid } = await termFees(supabase, school.id, term)
  const pupil = students.find((s) => s.id === student)
  if (!pupil) back(slug, page, 'Choose a student.')
  const book = ledger(pupil, bills, paid)
  const shares = autoAllocate(book.lines, amount)
  if (!shares) back(slug, page, `That is more than this student has left to pay this term (₦${book.left.toLocaleString('en-NG')}). Nothing was recorded.`)
  const day = t(fd, 'paid_on')
  const { data: id, error } = await supabase.rpc('record_payment', {
    p_school: school.id, p_student: student, p_amount: amount, p_method: method, p_reference: t(fd, 'reference'), p_note: t(fd, 'note'),
    p_paid_at: /^\d{4}-\d{2}-\d{2}$/.test(day) && day !== new Date().toISOString().slice(0, 10) ? `${day}T12:00:00Z` : new Date().toISOString(), p_allocations: shares,
  })
  if (error || !id) back(slug, page, denied)
  const { data: who } = await supabase.from('students').select('user_id').eq('school_id', school.id).eq('id', student).maybeSingle()
  await notify({ school: school.id, roles: ['student'], users: [who?.user_id], title: 'Payment recorded', body: `${naira(amount)} was recorded. Your receipt is ready.`, go: 'srcpt' })
  redirect(`/school/${slug}/receipt/${id}`)
}

export async function voidPayment(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const reason = t(fd, 'reason')
  if (!reason) back(slug, 'paylog', 'Say why the payment is being cancelled.')
  const { error, data } = await supabase.from('payments').update({ status: 'voided', note: `Cancelled: ${reason}` }).eq('school_id', school.id).eq('id', t(fd, 'id')).eq('status', 'success').select('id')
  if (error || !data?.length) back(slug, 'paylog', denied)
  await supabase.from('receipts').update({ is_void: true, void_reason: reason }).eq('school_id', school.id).eq('payment_id', t(fd, 'id'))
  back(slug, 'paylog', undefined, 'Payment cancelled. It no longer counts towards the student’s fees.')
}

// ---------- fee rules ----------
export async function saveRules(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data: row } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const rules = Object.fromEntries(RULES.map(([key, , byDefault]) => [key, [0, 25, 50, 75, 100].includes(Number(t(fd, key))) ? Number(t(fd, key)) : byDefault]))
  const { error, data } = await supabase.from('schools').update({ profile: { ...((row?.profile ?? {}) as object), rules } }).eq('id', school.id).select('id')
  back(slug, 'frules', error || !data?.length ? 'Only the school admin can change the fee rules.' : undefined, 'Fee rules saved.')
}

// ---------- payments waiting to be checked ----------
export async function decideTransfer(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canFinance } = await getSchool(slug)
  if (!canFinance) back(slug, 'feestat', denied)
  const id = t(fd, 'id')
  const { data: paid } = await supabase.from('payments').select('amount, student_id').eq('school_id', school.id).eq('id', id).maybeSingle()
  const { data: owner } = paid ? await supabase.from('students').select('user_id').eq('school_id', school.id).eq('id', paid.student_id).maybeSingle() : { data: null }
  const payer = owner?.user_id
  if (t(fd, 'decision') === 'confirm') {
    const { data: number, error } = await supabase.rpc('confirm_payment', { p_payment: id })
    if (!error && number) await notify({ school: school.id, roles: ['student'], users: [payer], title: 'Transfer approved', body: `Your transfer of ${naira(Number(paid?.amount ?? 0))} was approved. Receipt ${number} is ready.`, go: 'srcpt' })
    back(slug, 'feestat', error || !number ? 'That payment could not be confirmed.' : undefined, `Payment confirmed. Receipt ${number} is ready.`)
  }
  const { error, data } = await supabase.from('payments').update({ status: 'rejected' }).eq('school_id', school.id).eq('id', id).eq('status', 'pending_review').select('id')
  if (!error && data?.length) await notify({ school: school.id, roles: ['student'], users: [payer], title: 'Transfer not approved', body: `Your transfer of ${naira(Number(paid?.amount ?? 0))} was rejected. Please contact the school.`, go: 'pay2' })
  back(slug, 'feestat', error || !data?.length ? 'That payment could not be rejected.' : undefined, 'Transfer rejected. It does not count towards the student’s fees.')
}

// ---------- the school's own bank account and Paystack ----------
export async function saveSchoolAccount(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const label = t(fd, 'label')
  const { bank, error } = readBank((k) => t(fd, k), true)
  if (!label) back(slug, 'pay', 'Say what the account is for, for example School fees or PTA.')
  if (!bank) back(slug, 'pay', error)
  const id = t(fd, 'id')
  const { count } = await supabase.from('school_bank_accounts').select('id', { count: 'exact', head: true }).eq('school_id', school.id)
  const res = id
    ? await supabase.from('school_bank_accounts').update({ label, ...bank }).eq('school_id', school.id).eq('id', id).select('id')
    : await supabase.from('school_bank_accounts').insert({ school_id: school.id, label, ...bank, is_main: !count }).select('id')
  if (res.error?.code === '23505') back(slug, 'pay', `You already have an account called “${label}”. Give this one another name.`)
  back(slug, 'pay', res.error || !res.data?.length ? 'Only the school admin can change payment settings.' : undefined, 'Bank account saved. Parents see it when they pay by transfer.')
}

export async function mainSchoolAccount(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase } = await getSchool(slug)
  const { data: ok, error } = await supabase.rpc('set_main_account', { p_account: t(fd, 'id') })
  back(slug, 'pay', error || ok !== true ? 'Only the school admin can change payment settings.' : undefined, 'Main account changed. Bills with no account of their own are now paid into it.')
}

export async function removeSchoolAccount(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data: all } = await supabase.from('school_bank_accounts').select('id, is_main').eq('school_id', school.id)
  const target = (all ?? []).find((a) => a.id === t(fd, 'id'))
  if (target?.is_main && (all ?? []).length > 1) back(slug, 'pay', 'Make another account the main one first, then remove this one.')
  const { data, error } = await supabase.from('school_bank_accounts').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'pay', error || !data?.length ? 'Only the school admin can change payment settings.' : undefined, 'Account removed. Its bills are now paid into the main account.')
}

export async function saveSchoolPaystack(fd: FormData) {
  const slug = t(fd, 'slug')
  const { school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, 'pay', 'Only the school admin can change payment settings.')
  const key = t(fd, 'paystack_secret')
  const remove = t(fd, 'remove') === 'yes'
  if (!remove && !/^sk_(test|live)_[A-Za-z0-9]+$/.test(key)) back(slug, 'pay', 'That is not a Paystack secret key. It starts with sk_test_ or sk_live_. Do not use the public key (pk_).')
  if (!remove) {
    const check = await keyWorks(key)
    if (!check.ok) back(slug, 'pay', `The key was not saved. ${check.reason}`)
  }
  let admin
  try {
    admin = createAdminClient()
  } catch {
    back(slug, 'pay', 'The key cannot be saved yet: the server is missing its secret key.')
  }
  const { error } = await admin.from('school_secrets').upsert({ school_id: school.id, paystack_secret: remove ? null : key, updated_at: new Date().toISOString() })
  back(slug, 'pay', error ? 'The key could not be saved. Please try again.' : undefined, remove ? 'Paystack is disconnected. Parents can still pay by bank transfer.' : key.startsWith('sk_live_') ? 'Paystack is connected with your live key. Parents can now pay online.' : 'Paystack is connected with your test key. No real money moves until you save the live key.')
}

// Sends a bell reminder to every student who still owes a compulsory fee this term (in one class, or the whole school).
export async function remindDefaulters(fd: FormData) {
  const slug = t(fd, 'slug')
  const term = t(fd, 'term_id')
  const room = t(fd, 'class')
  const page = `feestat?term=${term}${room ? `&class=${room}` : ''}`
  const { supabase, school, canFinance } = await getSchool(slug)
  if (!canFinance) back(slug, page, denied)
  const { students, bills, paid } = await termFees(supabase, school.id, term, room || undefined)
  const owing = students.map((s) => ({ s, book: ledger(s, bills, paid) })).filter((x) => x.book.balance > 0)
  if (!owing.length) back(slug, page, 'Nobody owes a compulsory fee here.')
  const { data: logins } = await supabase.from('students').select('id, user_id').eq('school_id', school.id).not('user_id', 'is', null).limit(5000)
  const login = new Map((logins ?? []).map((x) => [x.id, x.user_id as string]))
  const reach = owing.filter((x) => login.has(x.s.id))
  for (let i = 0; i < reach.length; i += 200) {
    await notify(...reach.slice(i, i + 200).map((x) => ({ school: school.id, roles: ['student'], users: [login.get(x.s.id)], title: 'School fees reminder', body: `${naira(x.book.balance)} of this term’s compulsory fees is still unpaid.`, go: 'pay2' })))
  }
  redirect(`/school/${slug}/${page}&ok=${encodeURIComponent(`Reminder sent to ${reach.length} of ${owing.length} owing students.${reach.length < owing.length ? ' The rest have no portal sign-in yet.' : ''}`)}`)
}
