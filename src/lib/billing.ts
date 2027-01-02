import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { rates } from './rates'
import { standing, type Standing } from './plan-lock'

export type PlanPayment = { id: string; term_id: string; students: number; rate: number; amount: number; method: string; status: string; reference: string; depositor: string | null; depositor_bank: string | null; paid_on: string | null; created_at: string }

// What the school owes Bloom Campus this term. Money already paid covers students at the current plan's rate,
// so changing plan mid-term never loses a payment: it only changes how many students that money covers.
export async function billingState(supabase: SupabaseClient, school: { id: string; plan: string }) {
  const [{ data: term }, { count }, { data: payments }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, starts_on').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
    supabase.from('students').select('id', { count: 'exact', head: true }).eq('school_id', school.id).eq('status', 'active'),
    supabase.from('plan_payments').select('id, term_id, students, rate, amount, method, status, reference, depositor, depositor_bank, paid_on, created_at').eq('school_id', school.id).order('created_at', { ascending: false }),
  ])
  const price = await rates()
  const rate = price[school.plan] ?? price.standard
  const active = count ?? 0
  const all = (payments ?? []) as PlanPayment[]
  const paid = all.filter((p) => term && p.term_id === term.id && p.status === 'paid').reduce((sum, p) => sum + Number(p.amount), 0)
  const waiting = all.filter((p) => term && p.term_id === term.id && p.status === 'pending' && p.method === 'transfer').reduce((sum, p) => sum + Number(p.amount), 0)
  const covered = Math.min(active, Math.floor(paid / rate))
  return { term, rate, active, payments: all, paid, waiting, covered, left: active - covered }
}

// Whether this school's unpaid plan has paused anything. Read with the server's own access, because only the
// school admin may open the payment records themselves. If it cannot be read, nothing is paused.
export async function planStanding(school: { id: string; plan: string }): Promise<Standing> {
  try {
    const { createAdminClient } = await import('./supabase/admin')
    return standing(await billingState(createAdminClient(), school), new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }))
  } catch {
    return { locked: false, owing: 0, left: 0, graceEnds: null }
  }
}
