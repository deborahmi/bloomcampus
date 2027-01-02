'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@supabase/supabase-js'
import { notify } from '@/lib/notify'

export type RegisterState = { error?: string; code?: { email: string; sent: boolean; note?: string }; done?: { school: string; email: string } } | null

// A plain client with no sign-in kept: used only to send and check the emailed code.
const mailer = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
const PLANS = ['basic', 'standard', 'premium']
const LEVELS = ['nursery', 'primary', 'secondary']
const MODES = ['day', 'boarding', 'both']
const text = (fd: FormData, key: string, max: number) => String(fd.get(key) ?? '').trim().slice(0, max)
const toCode = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50)

// A school signs itself up from the landing page. It is saved as "waiting for approval": nobody can use it
// until the Bloom Campus owner approves it, so a made-up sign-up opens nothing.
export async function registerSchool(_prev: RegisterState, fd: FormData): Promise<RegisterState> {
  // A box people cannot see. Only automatic form-fillers complete it, so a filled one is quietly dropped.
  if (String(fd.get('website') ?? '')) return { done: { school: 'Your school', email: '' } }
  const name = text(fd, 'name', 100)
  const plan = text(fd, 'plan', 20)
  const mode = text(fd, 'boarding_mode', 20)
  const levels = fd.getAll('levels').map(String).filter((l) => LEVELS.includes(l))
  const surname = text(fd, 'surname', 60)
  const firstName = text(fd, 'first_name', 60)
  const phone = text(fd, 'phone', 30)
  const email = text(fd, 'email', 120).toLowerCase()
  const password = String(fd.get('password') ?? '')
  if (name.length < 3 || !toCode(name)) return { error: 'Enter the school’s full name.' }
  if (!PLANS.includes(plan) || !MODES.includes(mode)) return { error: 'Choose a plan and whether the school is day, boarding or both.' }
  if (!levels.length) return { error: 'Tick at least one level the school teaches.' }
  if (!surname || !firstName) return { error: 'Enter your surname and first name.' }
  if (phone.replace(/\D/g, '').length < 7) return { error: 'Enter a phone number Bloom Campus can call.' }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { error: 'That email address does not look right.' }
  if (password.length < 8) return { error: 'Choose a password of at least 8 characters.' }
  if (password !== String(fd.get('password2') ?? '')) return { error: 'The two passwords are not the same.' }
  if (fd.get('agree') !== 'on') return { error: 'Tick the box to confirm you may register this school.' }

  let admin
  try { admin = createAdminClient() } catch { return { error: 'Registration is not available right now. Please try again later.' } }
  // A ceiling on sign-ups in a day, so nobody can flood the approval list.
  const since = new Date(Date.now() - 86400000).toISOString()
  const { count } = await admin.from('schools').select('id', { count: 'exact', head: true }).eq('status', 'pending').gte('created_at', since)
  if ((count ?? 0) >= 40) return { error: 'A very large number of schools have registered today. Please try again tomorrow.' }

  // The web address is made from the name; a number is added if another school already has it.
  const base = toCode(name)
  let slug = base
  for (let n = 2; n < 40; n++) {
    const { data: taken } = await admin.from('schools').select('id').eq('slug', slug).maybeSingle()
    if (!taken) break
    slug = `${base}-${n}`
  }
  // The account cannot sign in until the email address is proven with the code sent to it.
  const { data: created, error: userError } = await admin.auth.admin.createUser({ email, password, email_confirm: false })
  if (userError || !created.user) return { error: /already/i.test(userError?.message ?? '') ? 'An account with that email already exists. Sign in instead, or use another email.' : 'Your account could not be created. Please try again.' }
  const userId = created.user.id
  const { data: school, error: schoolError } = await admin.from('schools').insert({ name, slug, plan, levels, boarding_mode: mode, status: 'pending', profile: { phone, email } }).select('id').single()
  let failed = schoolError
  if (!failed && school) {
    const { error: e1 } = await admin.from('memberships').insert({ school_id: school.id, user_id: userId, role: 'admin' })
    const { error: e2 } = e1 ? { error: e1 } : await admin.from('staff').insert({ school_id: school.id, user_id: userId, surname, first_name: firstName, email, phone, position: 'Proprietor', kind: 'admin' })
    failed = e1 ?? e2
  }
  if (failed) {
    // Undo the half-made school so nothing is left behind.
    if (school) await admin.from('schools').delete().eq('id', school.id)
    await admin.auth.admin.deleteUser(userId)
    return { error: 'The school could not be registered. Nothing was saved. Please try again.' }
  }
  const { error: mailError } = await mailer().auth.resend({ type: 'signup', email })
  if (mailError) {
    // The code could not be emailed (for example the email service is not set up yet). The registration is kept,
    // and the owner is told the address is not proven.
    await notify({ roles: ['owner'], title: 'New school registered: email NOT verified', body: `${name} (${plan} plan). The code email could not be sent. ${firstName} ${surname}, ${phone}, ${email}.`, go: 'schools' })
    return { code: { email, sent: false } }
  }
  return { code: { email, sent: true } }
}

// The second step: the six-digit code from the email proves the address belongs to the person registering.
export async function verifySchoolCode(_prev: RegisterState, fd: FormData): Promise<RegisterState> {
  const email = text(fd, 'email', 120).toLowerCase()
  const token = text(fd, 'code', 12).replace(/\D/g, '')
  const again = (error: string): RegisterState => ({ error, code: { email, sent: true } })
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return again('Enter the email address you registered with.')
  if (fd.get('resend') === '1') {
    const { error } = await mailer().auth.resend({ type: 'signup', email })
    return { code: { email, sent: true, note: error ? 'A new code could not be sent yet. Wait a minute and try again.' : 'A new code is on its way. It can take a minute to arrive.' } }
  }
  if (token.length !== 6) return again('Enter the 6-digit code from the email.')
  const { data, error } = await mailer().auth.verifyOtp({ email, token, type: 'email' })
  if (error || !data.user) return again('That code is wrong or has expired. Check it, or ask for a new one.')
  let admin
  try { admin = createAdminClient() } catch { return again('The code was right, but the school could not be updated. Please contact Bloom Campus.') }
  const { data: mine } = await admin.from('memberships').select('school_id, schools ( id, name, plan, status, verified_at )').eq('user_id', data.user.id).eq('role', 'admin')
  const waiting = (mine ?? []).map((m) => m.schools as unknown as { id: string; name: string; plan: string; status: string; verified_at: string | null } | null).filter((x): x is NonNullable<typeof x> => !!x && !x.verified_at)
  for (const school of waiting) {
    await admin.from('schools').update({ verified_at: new Date().toISOString() }).eq('id', school.id)
    await notify({ roles: ['owner'], title: 'New school needs activation', body: `${school.name} registered (${school.plan} plan) and its email is verified.`, go: 'schools' })
  }
  return { done: { school: waiting[0]?.name ?? 'Your school', email } }
}
