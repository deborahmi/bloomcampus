import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Bill } from './fees'

// Reads every row of a query, a thousand at a time, so large schools are never cut short.
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null }>): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += 1000) {
    const { data } = await page(from, from + 999)
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) return rows
  }
}

export type FeeStudent = { id: string; surname: string; first_name: string; admission_no: string; classroom_id: string; residence: string }

// Everything needed to work out fees for one term: the students, the bills, and confirmed money per student and bill.
export async function termFees(supabase: SupabaseClient, schoolId: string, termId: string, classId?: string) {
  const [students, { data: bills }] = await Promise.all([
    all<FeeStudent>((from, to) => {
      let q = supabase.from('students').select('id, surname, first_name, admission_no, classroom_id, residence').eq('school_id', schoolId).eq('status', 'active').order('surname').order('first_name').range(from, to)
      if (classId) q = q.eq('classroom_id', classId)
      return q
    }),
    supabase.from('bills').select('id, term_id, name, classroom_id, applies_to, amount, amount_boarding, compulsory, is_hostel, due_on, account_id, student_id').eq('school_id', schoolId).eq('term_id', termId).order('compulsory', { ascending: false }).order('name'),
  ])
  const list = (bills ?? []) as Bill[]
  const ids = list.map((b) => b.id)
  const rows = ids.length
    ? await all<{ bill_id: string; amount: number; payments: { student_id: string; status: string } }>((from, to) =>
        supabase.from('payment_allocations').select('bill_id, amount, payments!inner ( student_id, status )').eq('school_id', schoolId).in('bill_id', ids).eq('payments.status', 'success').order('payment_id').range(from, to) as unknown as PromiseLike<{ data: { bill_id: string; amount: number; payments: { student_id: string; status: string } }[] | null }>
      )
    : []
  const paid = new Map<string, number>()
  for (const r of rows) {
    const key = `${r.payments.student_id}:${r.bill_id}`
    paid.set(key, (paid.get(key) ?? 0) + Number(r.amount))
  }
  return { students, bills: list, paid }
}

export async function termsAndRooms(supabase: SupabaseClient, schoolId: string) {
  const [{ data: terms }, { data: rooms }] = await Promise.all([
    supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', schoolId).order('session_year', { ascending: false }).order('term_no', { ascending: false }),
    supabase.from('classrooms').select('id, name').eq('school_id', schoolId).order('sort_order').order('name'),
  ])
  return { terms: terms ?? [], rooms: rooms ?? [] }
}

// Whether one of the school's Fee Rules is keeping this student out of something (homework, lesson notes…).
// Returns null when it is open, or how much must be paid and how much has been.
export async function feeLock(supabase: SupabaseClient, schoolId: string, studentId: string, rule: string): Promise<{ need: number; pct: number } | null> {
  const { ledger, rulesOf } = await import('./fees')
  const [{ data: term }, { data: prof }] = await Promise.all([
    supabase.from('terms').select('id').eq('school_id', schoolId).eq('is_current', true).maybeSingle(),
    supabase.from('schools').select('profile').eq('id', schoolId).single(),
  ])
  const need = rulesOf(prof?.profile)[rule] ?? 0
  if (!term || need <= 0) return null
  const { students, bills, paid } = await termFees(supabase, schoolId, term.id)
  const pupil = students.find((s) => s.id === studentId)
  const pct = pupil ? ledger(pupil, bills, paid).pct : 100
  return pct < need ? { need, pct } : null
}
