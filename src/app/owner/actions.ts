'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { readBank } from '@/lib/bank'
import { keyWorks } from '@/lib/paystack'
import { requireOwner } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase/admin'

export type FormState = { error?: string; ok?: string } | null

const PLANS = ['basic', 'standard', 'premium']
const LEVELS = ['nursery', 'primary', 'secondary']
const MODES = ['day', 'boarding', 'both']
const STATUSES = ['pending', 'active', 'suspended']
const text = (fd: FormData, key: string) => String(fd.get(key) ?? '').trim()
const toCode = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

export async function createSchool(_prev: FormState, fd: FormData): Promise<FormState> {
  await requireOwner()
  const name = text(fd, 'name')
  const slug = toCode(text(fd, 'slug') || name)
  const plan = text(fd, 'plan')
  const mode = text(fd, 'boarding_mode')
  const levels = fd.getAll('levels').map(String).filter((l) => LEVELS.includes(l))
  const surname = text(fd, 'surname')
  const firstName = text(fd, 'first_name')
  const email = text(fd, 'email').toLowerCase()
  const password = String(fd.get('password') ?? '')

  if (!name || !slug) return { error: 'Enter the school name.' }
  if (!PLANS.includes(plan) || !MODES.includes(mode)) return { error: 'Choose a plan and whether the school is day, boarding or both.' }
  if (!levels.length) return { error: 'Tick at least one level the school teaches.' }
  if (!surname || !firstName) return { error: "Enter the school admin's surname and first name." }
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter the school admin's email address." }
  if (password.length < 8) return { error: 'The starting password must be at least 8 characters.' }

  const admin = createAdminClient()
  const { data: taken } = await admin.from('schools').select('id').eq('slug', slug).maybeSingle()
  if (taken) return { error: `The school code "${slug}" is already in use. Choose another.` }

  const { data: created, error: userError } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (userError || !created.user) {
    return { error: /already/i.test(userError?.message ?? '') ? 'An account with that email already exists.' : 'We could not create the admin account. Please try again.' }
  }
  const userId = created.user.id

  const { data: school, error: schoolError } = await admin
    .from('schools')
    .insert({ name, slug, plan, levels, boarding_mode: mode, status: 'active' })
    .select('id')
    .single()
  let failed = schoolError
  if (!failed && school) {
    const { error: e1 } = await admin.from('memberships').insert({ school_id: school.id, user_id: userId, role: 'admin' })
    const { error: e2 } = e1
      ? { error: e1 }
      : await admin.from('staff').insert({ school_id: school.id, user_id: userId, surname, first_name: firstName, email, position: 'Proprietor', kind: 'admin' })
    failed = e1 ?? e2
  }
  if (failed) {
    // Undo the half-made school so nothing is left behind. Deleting the school removes its rows too.
    if (school) await admin.from('schools').delete().eq('id', school.id)
    await admin.auth.admin.deleteUser(userId)
    return { error: 'We could not create the school. Nothing was saved. Please try again.' }
  }
  revalidatePath('/owner', 'layout')
  return { ok: `${name} is ready. The admin signs in with ${email} and the starting password you set.` }
}

export async function updateSchool(fd: FormData) {
  await requireOwner()
  const id = text(fd, 'id')
  const plan = text(fd, 'plan')
  const status = text(fd, 'status')
  if (!id || !PLANS.includes(plan) || !STATUSES.includes(status)) return
  await createAdminClient().from('schools').update({ plan, status }).eq('id', id)
  revalidatePath('/owner', 'layout')
}

// ---------- school payments ----------
export async function decidePayment(fd: FormData) {
  await requireOwner()
  const id = text(fd, 'id')
  const status = text(fd, 'decision') === 'paid' ? 'paid' : 'rejected'
  if (!id) return
  await createAdminClient().from('plan_payments').update({ status, decided_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending')
  revalidatePath('/owner', 'layout')
}

export async function saveBank(fd: FormData) {
  await requireOwner()
  const { bank, error } = readBank((k) => text(fd, k), true)
  if (!bank) redirect(`/owner/spay?error=${encodeURIComponent(error ?? '')}`)
  await createAdminClient().from('platform_settings').update(bank).eq('id', true)
  redirect(`/owner/spay?ok=${encodeURIComponent('Bank account saved. Schools now see it when they pay by transfer.')}`)
}

// ---------- approving new schools and branches ----------
export async function decideSchool(fd: FormData) {
  await requireOwner()
  const id = text(fd, 'id')
  if (!id) return
  const admin = createAdminClient()
  if (text(fd, 'decision') === 'approve') {
    await admin.from('schools').update({ status: 'active' }).eq('id', id).eq('status', 'pending')
  } else {
    // Only a school that was never opened can be turned down, so no records are ever lost this way.
    await admin.from('schools').delete().eq('id', id).eq('status', 'pending')
  }
  revalidatePath('/owner', 'layout')
}

// ---------- Bloom Campus's own Paystack account ----------
export async function savePaystack(fd: FormData) {
  await requireOwner()
  const key = text(fd, 'paystack_secret')
  const to = (kind: 'error' | 'ok', message: string): never => redirect(`/owner/spay?${kind}=${encodeURIComponent(message)}`)
  if (!/^sk_(test|live)_[A-Za-z0-9]+$/.test(key)) to('error', 'That is not a Paystack secret key. It starts with sk_test_ or sk_live_. Do not use the public key (pk_).')
  const check = await keyWorks(key)
  if (!check.ok) to('error', `The key was not saved. ${check.reason}`)
  const { error } = await createAdminClient().from('platform_secrets').update({ paystack_secret: key, updated_at: new Date().toISOString() }).eq('id', true)
  if (error) to('error', 'The key could not be saved. Please try again.')
  to('ok', key.startsWith('sk_live_') ? 'Paystack is connected with your live key. Schools can now pay online.' : 'Paystack is connected with your test key. No real money moves until you save the live key.')
}

export async function removePaystack() {
  await requireOwner()
  await createAdminClient().from('platform_secrets').update({ paystack_secret: null, updated_at: new Date().toISOString() }).eq('id', true)
  redirect(`/owner/spay?ok=${encodeURIComponent('Paystack is disconnected. Schools can still pay by bank transfer.')}`)
}

// ---------- notices from Bloom Campus to schools ----------
export async function postNotice(fd: FormData) {
  const supabase = await requireOwner()
  const title = text(fd, 'title')
  const body = text(fd, 'body')
  if (!title || !body) redirect(`/owner/notice?error=${encodeURIComponent('Add a title and a message.')}`)
  const schools = fd.getAll('schools').map(String).filter((id) => /^[0-9a-f-]{36}$/.test(id))
  const audience = text(fd, 'audience')
  const expires = text(fd, 'expires_on')
  const { error } = await supabase.from('platform_notices').insert({ title, body, audience: ['staff', 'admins'].includes(audience) ? audience : 'everyone', school_ids: schools.length ? schools : null, expires_on: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? expires : null })
  redirect(`/owner/notice?${error ? `error=${encodeURIComponent('The notice could not be posted.')}` : `ok=${encodeURIComponent('Notice posted.')}`}`)
}

export async function deleteNotice(fd: FormData) {
  const supabase = await requireOwner()
  await supabase.from('platform_notices').delete().eq('id', text(fd, 'id'))
  redirect('/owner/notice')
}
