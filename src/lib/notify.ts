import 'server-only'
import { after } from 'next/server'
import { createAdminClient } from './supabase/admin'
import { emailNotes, mailReady } from './mailer'

// One bell notification. `school` left out means it is for the platform owner.
// `users` narrows it to named people; `classroom` narrows the student role to one class.
export type Note = { school?: string | null; roles: string[]; users?: (string | null | undefined)[]; classroom?: string | null; title: string; body?: string; go?: string }

// Sends notifications after an action has already been allowed and done. It never stops the action:
// if the bell cannot be written to, the work the person did still stands.
export async function notify(...notes: Note[]) {
  try {
    const rows = notes
      .map((n) => ({ n, users: n.users ? [...new Set(n.users.filter((u): u is string => !!u))] : null }))
      .filter(({ n, users }) => n.roles.length && (!users || users.length))
      .map(({ n, users }) => ({ school_id: n.school ?? null, roles: n.roles, user_ids: users, classroom_id: n.classroom ?? null, title: n.title.slice(0, 120), body: (n.body ?? '').slice(0, 300), go: n.go ?? null }))
    if (!rows.length) return
    await createAdminClient().from('notifications').insert(rows)
    // Email copies go out after the page has answered, so nobody waits for the mail server.
    if (mailReady()) {
      try { after(() => emailNotes(rows)) } catch { await emailNotes(rows) }
    }
  } catch { /* the bell is a convenience */ }
}
export const MGMT = ['admin', 'principal', 'vice_principal', 'head_teacher']
export const FINANCE = ['admin', 'accountant']
