'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { isMonth, payLines } from '@/lib/payroll'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const isDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v)
const today = () => new Date().toISOString().slice(0, 10)

// ---------- lesson notes ----------
export async function saveNote(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = t(fd, 'back') || 'notes'
  const { supabase, school, userId } = await getSchool(slug)
  const cs = t(fd, 'class_subject_id')
  const topic = t(fd, 'topic')
  const week = Number(t(fd, 'week'))
  if (!cs) back(slug, page, 'Choose the class and subject.')
  if (!topic) back(slug, page, 'Enter the topic.')
  const row = { class_subject_id: cs, topic, body: t(fd, 'body'), week: week >= 1 && week <= 20 ? week : null, term_id: t(fd, 'term_id') || null }
  const id = t(fd, 'id')
  const { error, data } = id
    ? await supabase.from('lesson_notes').update(row).eq('school_id', school.id).eq('id', id).select('id')
    : await supabase.from('lesson_notes').insert({ ...row, school_id: school.id, created_by: userId }).select('id')
  back(slug, page, error || !data?.length ? 'You can only write notes for a subject you teach.' : undefined)
}

export async function deleteNote(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = t(fd, 'back') || 'notes'
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('lesson_notes').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, page, error || !data?.length ? 'You can only remove notes for a subject you teach.' : undefined)
}

// ---------- newsletters ----------
export async function saveNewsletter(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const title = t(fd, 'title')
  const body = t(fd, 'body')
  if (!title || !body) back(slug, 'news', 'Enter a title and the message.')
  const row = { title, body, issue_date: isDay(t(fd, 'issue_date')) ? t(fd, 'issue_date') : today(), audience: ['nursery_primary', 'secondary'].includes(t(fd, 'audience')) ? t(fd, 'audience') : 'all' }
  const id = t(fd, 'id')
  let author: string | null = null
  if (!id) {
    const { data: me } = await supabase.from('staff').select('title, first_name, surname, position').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
    author = me ? `${me.title ? `${me.title}. ` : ''}${me.first_name} ${me.surname}, ${me.position}` : null
  }
  const { error, data } = id
    ? await supabase.from('newsletters').update(row).eq('school_id', school.id).eq('id', id).select('id')
    : await supabase.from('newsletters').insert({ ...row, school_id: school.id, created_by: userId, author }).select('id')
  back(slug, 'news', error || !data?.length ? 'Only the school admin, principal, vice principal and head teacher can write newsletters.' : undefined)
}

export async function deleteNewsletter(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('newsletters').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'news', error || !data?.length ? 'Only the school’s management can remove newsletters.' : undefined)
}

// ---------- expenses ----------
export async function saveExpense(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const item = t(fd, 'item')
  const amount = Math.round(Number(t(fd, 'amount')) * 100) / 100
  if (!item || !(amount >= 0) || t(fd, 'amount') === '') back(slug, 'exp', 'Enter the item and the amount.')
  const row = { item, category: t(fd, 'category') || 'General', amount, spent_on: isDay(t(fd, 'spent_on')) ? t(fd, 'spent_on') : today() }
  const id = t(fd, 'id')
  const { error, data } = id
    ? await supabase.from('expenses').update(row).eq('school_id', school.id).eq('id', id).is('payroll_month', null).select('id')
    : await supabase.from('expenses').insert({ ...row, school_id: school.id, created_by: userId }).select('id')
  back(slug, 'exp', error || !data?.length ? 'Only the school admin and accountant can record expenses.' : undefined)
}

export async function deleteExpense(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { error, data } = await supabase.from('expenses').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).is('payroll_month', null).select('id')
  back(slug, 'exp', error || !data?.length ? 'That expense could not be removed.' : undefined)
}

// ---------- payroll: the accountant submits, the school admin verifies, then salaries are marked paid ----------
export async function payrollStep(fd: FormData) {
  const slug = t(fd, 'slug')
  const month = t(fd, 'month')
  const step = t(fd, 'step')
  const page = `exp?tab=payroll&month=${month}`
  const { supabase, school, canAdmin, canFinance, userId } = await getSchool(slug)
  if (!canFinance) back(slug, 'exp', 'Only the school admin and accountant can work on the payroll.')
  if (!isMonth(month)) back(slug, 'exp?tab=payroll', 'Choose the payroll month.')
  const { data: run } = await supabase.from('payroll_runs').select('status, total').eq('school_id', school.id).eq('month', month).maybeSingle()
  const status = run?.status ?? 'draft'
  const now = new Date().toISOString()

  if (step === 'submit') {
    if (status !== 'draft') back(slug, page, 'This payroll has already been submitted.')
    const [{ data: staff }, { data: pay }] = await Promise.all([
      supabase.from('staff').select('id, title, surname, first_name, position, section').eq('school_id', school.id).eq('status', 'active').order('surname'),
      supabase.from('staff_pay').select('staff_id, salary, pay_period, tax_id, bank_name, account_number, account_name').eq('school_id', school.id),
    ])
    const lines = payLines(staff ?? [], pay ?? [])
    const total = lines.reduce((n, l) => n + l.monthly, 0)
    if (!lines.length) back(slug, page, 'There are no active staff to pay.')
    if (!(total > 0)) back(slug, page, 'No salaries have been entered yet. Open each staff member and enter their salary first.')
    const { error } = await supabase.from('payroll_runs').upsert({ school_id: school.id, month, status: 'submitted', lines, total, submitted_by: userId, updated_at: now })
    back(slug, page, error ? 'The payroll could not be submitted.' : undefined, 'Payroll submitted. The school admin can now verify it.')
  }

  if (!canAdmin) back(slug, page, 'Only the school admin can verify a payroll, send it back or mark it paid.')
  const move = async (from: string[], to: string, extra: Record<string, unknown> = {}) => {
    const { data, error } = await supabase.from('payroll_runs').update({ status: to, updated_at: now, ...extra }).eq('school_id', school.id).eq('month', month).in('status', from).select('month')
    return !error && !!data?.length
  }
  if (step === 'verify') back(slug, page, (await move(['submitted'], 'verified', { verified_by: userId })) ? undefined : 'Only a submitted payroll can be verified.', 'Payroll verified. Salaries can now be paid.')
  if (step === 'back') back(slug, page, (await move(['submitted', 'verified'], 'draft', { verified_by: null })) ? undefined : 'This payroll cannot be sent back.', 'Payroll sent back to draft.')
  if (step === 'paid') {
    if (!(await move(['verified'], 'paid'))) back(slug, page, 'Only a verified payroll can be marked as paid.')
    const { error } = await supabase.from('expenses').insert({ school_id: school.id, item: `Staff salaries, ${month}`, category: 'Payroll', amount: Number(run?.total ?? 0), spent_on: today(), payroll_month: month, created_by: userId })
    back(slug, page, error ? 'The payroll is marked paid, but it could not be added to Expenses. Add it there by hand.' : undefined, 'Salaries marked as paid and added to Expenses.')
  }
  back(slug, page, 'Unknown step.')
}

// ---------- reset a staff member's password: the school admin only ----------
export async function resetPassword(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, 'reset', 'Only the school admin (proprietor) can reset passwords.')
  const password = String(fd.get('password') ?? '')
  if (password.length < 8) back(slug, 'reset', 'The new password must be 8 characters or more.')
  // The person must be on this school's own staff list; nobody else's sign-in can be touched from here.
  const { data: person } = await supabase.from('staff').select('user_id, first_name, surname').eq('school_id', school.id).eq('id', t(fd, 'staff_id')).maybeSingle()
  if (!person?.user_id) back(slug, 'reset', 'That person has no sign-in yet. Open them under Teachers, Accountants or Admins and give them one.')
  let admin
  try { admin = createAdminClient() } catch { back(slug, 'reset', 'Passwords cannot be changed yet: the server is missing its secret key.') }
  const { error } = await admin.auth.admin.updateUserById(person.user_id, { password })
  back(slug, 'reset', error ? 'The password could not be changed. Try a longer or less common password.' : undefined, `Password changed for ${person.first_name} ${person.surname}. Give it to them yourself; it is not shown again.`)
}
