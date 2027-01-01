import 'server-only'
import { getSchool } from './school'
import { termFees } from './fees-data'
import { ledger } from './fees'
import { createAdminClient } from './supabase/admin'
import { hostelFor, hostelSettings, rentOf, titleFor, type Rent } from './boarding'

export type Hostel = { id: string; name: string; gender: string }
export type Boarder = { user_id: string | null; id: string; surname: string; first_name: string; gender: string; classroom_id: string; residence: string }
export type Room = { id: string; hostel_id: string; name: string; beds: number }
export type Bunk = { student_id: string; hostel_id: string; room_id: string; bed: number }

// Everything a boarding screen needs: the hostels this person may work in, the one chosen, its boarders and their rent.
export async function hostelContext(slug: string, wanted?: string) {
  const ctx = await getSchool(slug)
  const { supabase, school, canManage, roles, userId } = ctx
  const isHouse = roles.includes('house_staff')
  const [{ data: prof }, { data: hostels }, { data: links }, { data: staff }, { data: rooms }, { data: bunks }, { data: students }, { data: term }] = await Promise.all([
    supabase.from('schools').select('profile').eq('id', school.id).single(),
    supabase.from('hostels').select('id, name, gender').eq('school_id', school.id).order('created_at'),
    supabase.from('hostel_staff').select('hostel_id, staff_id').eq('school_id', school.id),
    supabase.from('staff').select('id, user_id, title, first_name, surname, status').eq('school_id', school.id).order('surname'),
    supabase.from('hostel_rooms').select('id, hostel_id, name, beds').eq('school_id', school.id).order('name'),
    supabase.from('hostel_allocations').select('student_id, hostel_id, room_id, bed').eq('school_id', school.id),
    supabase.from('students').select('id, user_id, surname, first_name, gender, classroom_id, residence').eq('school_id', school.id).eq('status', 'active').eq('residence', 'boarding').order('surname').order('first_name').limit(5000),
    supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const settings = hostelSettings(prof?.profile)
  const all = (hostels ?? []) as Hostel[]
  const staffName = (s: { title: string | null; first_name: string; surname: string }) => `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`
  const me = (staff ?? []).find((s) => s.user_id === userId)
  const visible = canManage ? all : isHouse && me ? all.filter((h) => (links ?? []).some((l) => l.hostel_id === h.id && l.staff_id === me.id)) : []
  const current = visible.find((h) => h.id === wanted) ?? visible[0] ?? null
  const bunk = new Map(((bunks ?? []) as Bunk[]).map((b) => [b.student_id, b]))
  const boarders = ((students ?? []) as Boarder[]).filter((s) => current && hostelFor(s, bunk, all) === current.id)
  const keepers = (hostelId: string) => (links ?? []).filter((l) => l.hostel_id === hostelId).map((l) => (staff ?? []).find((s) => s.id === l.staff_id)).filter((s): s is NonNullable<typeof s> => !!s)
  // Fees are read with the server's own access, because house staff are not allowed to open the fee tables themselves.
  const rent = new Map<string, Rent>()
  const pct = new Map<string, number>()
  if (term && boarders.length && (canManage || isHouse)) {
    let reader = supabase
    try { reader = createAdminClient() } catch { /* no secret key on this server: fall back to what this person may read */ }
    const fees = await termFees(reader, school.id, term.id)
    for (const b of boarders) {
      rent.set(b.id, rentOf(b, fees.bills, fees.paid, settings))
      pct.set(b.id, ledger(b, fees.bills, fees.paid).pct)
    }
  }
  const cleared = (id: string) => rent.get(id) ?? { ok: true, paid: 0, total: 0, need: 0 }
  return {
    ...ctx, isHouse, settings, hostels: all, visible, current, boarders, rooms: (rooms ?? []) as Room[], bunk, termId: term?.id ?? null,
    staff: staff ?? [], links: links ?? [], keepers, staffName, rent: cleared, pct: (id: string) => pct.get(id) ?? 100,
    actor: me ? staffName(me) : canManage ? 'School management' : 'Staff',
    label: current ? titleFor(settings, current.gender) : '',
    name: (s: { first_name: string; surname: string }) => `${s.first_name} ${s.surname}`,
  }
}
