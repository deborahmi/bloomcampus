import 'server-only'
import nodemailer from 'nodemailer'
import { createAdminClient } from './supabase/admin'

// Email copies of bell notifications. Nothing is sent until the email service is set up on the server:
// SMTP_HOST, SMTP_USER, SMTP_PASS and EMAIL_FROM (and SMTP_PORT if it is not 587).
export type MailNote = { school_id: string | null; roles: string[]; user_ids: string[] | null; classroom_id: string | null; title: string; body: string; go: string | null }

const STAFF = ['admin', 'principal', 'vice_principal', 'head_teacher', 'accountant', 'teacher', 'house_staff']
const LIMIT = 300
const ok = (e: unknown): e is string => typeof e === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)
export const mailReady = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.EMAIL_FROM)
const site = () => (process.env.SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).replace(/\/+$/, '')

// Who gets the email. Staff always do. A student does only when the notification is for them by name
// (their payment, their exeat, their fee reminder): class-wide and school-wide notices stay in the bell,
// so one new homework does not become hundreds of emails.
async function addresses(n: MailNote): Promise<string[]> {
  if (!n.school_id) return ok(process.env.OWNER_EMAIL) ? [process.env.OWNER_EMAIL] : []
  const admin = createAdminClient()
  const out = new Set<string>()
  const staffRoles = n.roles.filter((r) => STAFF.includes(r))
  if (staffRoles.length) {
    const { data: members } = await admin.from('memberships').select('user_id').eq('school_id', n.school_id).eq('status', 'active').in('role', staffRoles).limit(2000)
    const ids = [...new Set((members ?? []).map((m) => m.user_id as string))].filter((id) => !n.user_ids || n.user_ids.includes(id))
    if (ids.length) {
      const { data: staff } = await admin.from('staff').select('email').eq('school_id', n.school_id).eq('status', 'active').in('user_id', ids.slice(0, 500))
      for (const s of staff ?? []) if (ok(s.email)) out.add(s.email.toLowerCase())
    }
  }
  if (n.roles.includes('student') && n.user_ids?.length) {
    const { data: students } = await admin.from('students').select('email').eq('school_id', n.school_id).eq('status', 'active').in('user_id', n.user_ids.slice(0, 500)).not('email', 'is', null)
    for (const s of students ?? []) if (ok(s.email)) out.add(s.email.toLowerCase())
  }
  return [...out].slice(0, LIMIT)
}

export async function emailNotes(notes: MailNote[]) {
  if (!mailReady() || !notes.length) return
  const port = Number(process.env.SMTP_PORT) || 587
  const transport = nodemailer.createTransport({ host: process.env.SMTP_HOST, port, secure: port === 465, auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } })
  const admin = createAdminClient()
  const schools = new Map<string, { name: string; slug: string }>()
  for (const n of notes.slice(0, 50)) {
    try {
      const to = await addresses(n)
      if (!to.length) continue
      let school: { name: string; slug: string } | undefined
      if (n.school_id) {
        school = schools.get(n.school_id)
        if (!school) {
          const { data } = await admin.from('schools').select('name, slug').eq('id', n.school_id).maybeSingle()
          if (data) { school = data; schools.set(n.school_id, data) }
        }
      }
      const link = site() ? (school ? `${site()}/school/${school.slug}${n.go ? `/${n.go}` : ''}` : `${site()}/owner${n.go ? `/${n.go}` : ''}`) : ''
      const text = [n.body, link ? `Open it in your portal: ${link}` : '', `— ${school?.name ?? 'Bloom Campus'}`, 'You are getting this because your email address is on your portal profile.'].filter(Boolean).join('\n\n')
      // Everyone is put in "bcc", so nobody sees anybody else's address. 40 people to a message.
      for (let i = 0; i < to.length; i += 40) {
        await transport.sendMail({ from: process.env.EMAIL_FROM, to: process.env.EMAIL_FROM, bcc: to.slice(i, i + 40), subject: `${n.title}${school ? ` · ${school.name}` : ''}`.slice(0, 180), text })
      }
    } catch { /* one failed email never stops the rest, or the action that caused it */ }
  }
  transport.close()
}
