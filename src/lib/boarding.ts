// Boarding rules with no database code, so the sums can be tested on their own.
import { amountFor, type Bill, type Pupil } from './fees'

export type HostelSettings = { f: string; m: string; type: 'amount' | 'percent'; val: number }
export function hostelSettings(profile: unknown): HostelSettings {
  const h = ((profile ?? {}) as { hostel?: Record<string, unknown> }).hostel ?? {}
  const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 40) : fallback)
  const val = Number(h.val)
  return { f: text(h.f, 'House mistress'), m: text(h.m, 'House master'), type: h.type === 'percent' ? 'percent' : 'amount', val: Number.isFinite(val) && val >= 0 ? val : 30000 }
}
export const titleFor = (s: HostelSettings, gender: string) => (gender === 'Male' ? s.m : s.f)

// Hostel rent for one boarder this term, and whether enough is paid for a bunk. No rent billed means cleared.
export type Rent = { ok: boolean; paid: number; total: number; need: number }
export function rentOf(pupil: Pupil, bills: Bill[], paid: Map<string, number>, s: HostelSettings): Rent {
  let total = 0
  let got = 0
  for (const b of bills) {
    if (!b.is_hostel) continue
    const due = amountFor(b, pupil)
    if (due === null) continue
    total += due
    got += Math.min(due, paid.get(`${pupil.id}:${b.id}`) ?? 0)
  }
  if (!total) return { ok: true, paid: 0, total: 0, need: 0 }
  const need = s.type === 'percent' ? (total * Math.min(100, s.val)) / 100 : Math.min(s.val, total)
  return { ok: got >= need, paid: got, total, need }
}

// A boarder belongs to the hostel they have a bunk in; without a bunk yet, to the first hostel for their gender.
export function hostelFor(student: { id: string; gender: string }, bunk: Map<string, { hostel_id: string }>, hostels: { id: string; gender: string }[]): string | null {
  return bunk.get(student.id)?.hostel_id ?? hostels.find((h) => h.gender === student.gender)?.id ?? null
}

export const EXEAT_OPEN = ['Approved', 'Left']
export const SESSIONS = ['Morning', 'Evening', 'Night']
export const MESSAGE_KINDS = ['Visiting day reminder', 'Missing provision list', 'Resumption instructions', 'General']
export const passNo = (n: number) => `EXE-${String(n).padStart(3, '0')}`

// Times are kept exact and shown in Nigerian time.
export const lagos = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
