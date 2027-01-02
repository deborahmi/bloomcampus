'use server'

import { createAdminClient } from '@/lib/supabase/admin'
import { notify } from '@/lib/notify'

export type RegisterState = { error?: string; done?: { school: string; email: string } } | null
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
  const { data: created, error: userError } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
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
  await notify({ roles: ['owner'], title: 'New school needs activation', body: `${name} registered (${plan} plan). ${firstName} ${surname}, ${phone}.`, go: 'schools' })
  return { done: { school: name, email } }
}
