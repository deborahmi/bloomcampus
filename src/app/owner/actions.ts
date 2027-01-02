'use server'

import { landingOf } from '@/lib/landing'
import { cleanEvent, fromPreset, themeOf, type SiteTheme } from '@/lib/site-theme'
import { naira } from '@/lib/plans'
import { notify } from '@/lib/notify'
import { revalidatePath, updateTag } from 'next/cache'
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
    .insert({ name, slug, plan, levels, boarding_mode: mode, status: 'active', verified_at: new Date().toISOString() })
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
  const { data: done } = await createAdminClient().from('plan_payments').update({ status, decided_at: new Date().toISOString() }).eq('id', id).eq('status', 'pending').select('school_id, amount, students')
  if (done?.length) await notify({ school: done[0].school_id, roles: ['admin'], title: status === 'paid' ? 'Bloom Campus confirmed your payment' : 'Payment not confirmed', body: status === 'paid' ? `${naira(done[0].amount)} for ${done[0].students} students was received. Thank you.` : `We could not confirm your transfer of ${naira(done[0].amount)}. Please contact Bloom Campus.`, go: 'billing' })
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
  if (!error) {
    const { data: all } = schools.length ? { data: schools.map((id) => ({ id })) } : await supabase.from('schools').select('id').eq('status', 'active').limit(2000)
    await notify(...(all ?? []).map((s) => ({ school: s.id, roles: ['admin'], title: 'New notice from Bloom Campus', body: title, go: 'notice' })))
  }
  redirect(`/owner/notice?${error ? `error=${encodeURIComponent('The notice could not be posted.')}` : `ok=${encodeURIComponent('Notice posted.')}`}`)
}

export async function deleteNotice(fd: FormData) {
  const supabase = await requireOwner()
  await supabase.from('platform_notices').delete().eq('id', text(fd, 'id'))
  redirect('/owner/notice')
}

// ---------- website theme ----------
const themesBack = (error?: string, ok?: string): never => redirect(`/owner/themes${error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''}`)
const lagosToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
// Reads the saved theme, lets the caller change it, and saves it back. Only the owner gets this far.
async function changeTheme(change: (t: SiteTheme) => SiteTheme | string): Promise<string | undefined> {
  await requireOwner()
  let admin
  try { admin = createAdminClient() } catch { return 'The theme cannot be saved yet: the server is missing its secret key.' }
  const { data } = await admin.from('platform_settings').select('theme').maybeSingle()
  const next = change(themeOf(data?.theme))
  if (typeof next === 'string') return next
  const { error } = await admin.from('platform_settings').update({ theme: next }).eq('id', true)
  return error ? 'The theme could not be saved. Please try again.' : undefined
}

export async function saveThemeRule(fd: FormData) {
  const theme = Number(text(fd, 'theme'))
  const error = await changeTheme((t) => ({ ...t, mode: text(fd, 'mode') === 'one' ? 'one' : 'all', theme: theme >= 0 && theme <= 4 ? Math.floor(theme) : t.theme, modes: text(fd, 'modes') !== 'light' }))
  themesBack(error, 'Saved. It applies to the whole website within a minute.')
}

export async function addEvent(fd: FormData) {
  const error = await changeTheme((t) => {
    if (t.events.length >= 30) return 'You have the most events the page can hold. Delete one first.'
    const made = fromPreset(text(fd, 'preset'), lagosToday(), t.events.map((e) => e.id))
    return made ? { ...t, events: [...t.events, made] } : 'Choose an event to add.'
  })
  themesBack(error, 'Event added. It is off until you turn it on or tell it to use its dates.')
}

export async function saveEvent(fd: FormData) {
  const id = text(fd, 'id')
  const step = text(fd, 'step')
  const error = await changeTheme((t) => {
    const old = t.events.find((e) => e.id === id)
    if (!old) return 'That event was not found.'
    if (step === 'delete') return { ...t, events: t.events.filter((e) => e.id !== id) }
    const state = step === 'on' ? 'on' : step === 'off' ? 'off' : step === 'dates' ? 'dates' : old.state
    const next = cleanEvent({
      id, name: text(fd, 'name'), emoji: text(fd, 'emoji'), start: text(fd, 'start'), end: text(fd, 'end'), deco: text(fd, 'deco'), syms: text(fd, 'syms'),
      recolor: fd.get('recolor') === 'on', b1: text(fd, 'b1'), b2: text(fd, 'b2'), sb: text(fd, 'sb'), msg: text(fd, 'msg'), banner: fd.get('banner') === 'on', welcome: text(fd, 'welcome'), tint: fd.get('tint') === 'on', side: text(fd, 'side'), state,
    })
    if (next.end && next.start && next.end < next.start) return 'The end date is before the start date.'
    if (state === 'dates' && !next.start) return 'Give the event a start date before telling it to use its dates.'
    // Only one event can be switched on by hand at a time.
    return { ...t, events: t.events.map((e) => (e.id === id ? next : state === 'on' && e.state === 'on' ? { ...e, state: 'off' as const } : e)) }
  })
  themesBack(error, step === 'delete' ? 'Event deleted.' : 'Event saved. The website follows within a minute.')
}

// ---------- website content ----------
// Reads a list of rows from a form: fields are named "<list>.<row>.<field>", with an order number and a Remove tick.
function formRows(fd: FormData, list: string, fields: string[]) {
  const out: { pos: number; row: Record<string, string> }[] = []
  for (let i = 0; i < 60; i++) {
    if (!fields.some((f) => fd.has(`${list}.${i}.${f}`))) continue
    const row = Object.fromEntries(fields.map((f) => [f, text(fd, `${list}.${i}.${f}`)]))
    if (fd.get(`${list}.${i}.del`) === 'on' || !Object.values(row).some(Boolean)) continue
    const pos = Number(text(fd, `${list}.${i}.pos`))
    out.push({ pos: Number.isFinite(pos) && text(fd, `${list}.${i}.pos`) !== '' ? pos : 1000 + i, row })
  }
  return out.sort((a, b) => a.pos - b.pos).map((x) => x.row)
}

export async function saveContent(fd: FormData) {
  await requireOwner()
  const section = text(fd, 'section')
  const back = (error?: string, ok?: string): never => redirect(`/owner/webcms?open=${section}&${error ? `error=${encodeURIComponent(error)}` : `ok=${encodeURIComponent(ok ?? '')}`}`)
  let admin
  try { admin = createAdminClient() } catch { return back('The website cannot be saved yet: the server is missing its secret key.') }
  const { data } = await admin.from('platform_settings').select('content').maybeSingle()
  const now = landingOf(data?.content)
  const cards = () => formRows(fd, 'items', ['icon', 'title', 'text'])
  const head = { title: text(fd, 'title'), sub: text(fd, 'sub') }
  let next: Record<string, unknown>
  if (section === 'restore') next = {}
  else if (section === 'hero') next = { ...now, hero: { ...head, chips: formRows(fd, 'chips', ['text']).map((r) => r.text), mock: { title: text(fd, 'mock_title'), hint: text(fd, 'mock_hint'), ok: text(fd, 'mock_ok'), rows: formRows(fd, 'rows', ['label', 'amount']).map((r) => [r.label, r.amount]) } } }
  else if (section === 'features' || section === 'roles') next = { ...now, [section]: { ...head, items: cards() } }
  else if (section === 'steps') next = { ...now, steps: { ...head, items: formRows(fd, 'items', ['title', 'text']) } }
  else if (section === 'faq') next = { ...now, faq: { ...head, items: formRows(fd, 'items', ['q', 'a']) } }
  else if (section === 'labels') next = { ...now, labels: Object.fromEntries(Object.keys(now.labels).map((k) => [k, text(fd, k)])) }
  else if (section === 'banner') next = { ...now, banner: { title: text(fd, 'title'), text: text(fd, 'text') } }
  else if (section === 'pricing') next = { ...now, pricing: { ...head, plans: now.pricing.plans.map((p, i) => ({ per: text(fd, `per.${i}`), items: formRows(fd, `plan${i}`, ['text', 'on']).map((r) => ({ text: r.text, on: r.on === 'on' })) })) } }
  else return back('Choose a section to save.')
  const change: Record<string, unknown> = { content: section === 'restore' ? null : landingOf(next) }
  if (section === 'pricing') {
    const typed = now.pricing.plans.map((p, i) => [p.name.toLowerCase(), text(fd, `price.${i}`)] as const)
    if (typed.some(([, v]) => !/^\d{1,7}$/.test(v))) return back('Each price must be a whole number of naira.')
    change.rates = Object.fromEntries(typed.map(([k, v]) => [k, Number(v)]))
  }
  const { error } = await admin.from('platform_settings').update(change).eq('id', true)
  if (!error) updateTag('landing')
  return back(error ? 'The website could not be saved. Please try again.' : undefined, section === 'restore' ? 'The original website wording is back.' : 'Saved. The landing page shows it now.')
}
