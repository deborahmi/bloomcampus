'use server'

import { revalidatePath } from 'next/cache'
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
  await createAdminClient().from('platform_settings').update({ bank_details: text(fd, 'bank_details') }).eq('id', true)
  revalidatePath('/owner', 'layout')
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
