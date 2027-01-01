'use server'

import { notify } from '@/lib/notify'
import { createAdminClient } from '@/lib/supabase/admin'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { hostelContext } from '@/lib/boarding-data'
import { feeLock } from '@/lib/fees-data'
import { MESSAGE_KINDS, SESSIONS, hostelFor, today } from '@/lib/boarding'
import { naira } from '@/lib/plans'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const [path, query] = page.split('?')
  const q = new URLSearchParams(query ?? '')
  if (error) q.set('error', error)
  else if (ok) q.set('ok', ok)
  redirect(`/school/${slug}/${path}${q.size ? `?${q}` : ''}`)
}
const mgmtOnly = 'Only the school’s management can set up hostels.'
const notYours = 'Only the school’s management and this hostel’s own staff can do that.'

// The hostel being worked in, checked against what this person may open.
async function inHostel(fd: FormData, page: string) {
  const slug = t(fd, 'slug')
  const c = await hostelContext(slug, t(fd, 'hostel'))
  const here = `${page}?hostel=${t(fd, 'hostel')}`
  if (!c.current || c.current.id !== t(fd, 'hostel')) back(slug, page, notYours)
  return { slug, c, here, hostel: c.current }
}

// ---------- setting up (management) ----------
export async function saveHostelRules(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, 'hostels', mgmtOnly)
  const val = Number(t(fd, 'val'))
  const type = t(fd, 'type') === 'percent' ? 'percent' : 'amount'
  if (!(val >= 0) || (type === 'percent' && val > 100)) back(slug, 'hostels', 'Enter the rent that must be paid: an amount in naira, or a percent from 0 to 100.')
  const { data: row } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const hostel = { f: t(fd, 'f').slice(0, 40) || 'House mistress', m: t(fd, 'm').slice(0, 40) || 'House master', type, val }
  const { data, error } = await supabase.from('schools').update({ profile: { ...((row?.profile ?? {}) as Record<string, unknown>), hostel } }).eq('id', school.id).select('id')
  back(slug, 'hostels', error || !data?.length ? 'Only the school admin can change these names and rules.' : undefined, 'Names and rules saved.')
}

export async function addHostel(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name').slice(0, 60)
  if (!name) back(slug, 'hostels', 'Enter the hostel’s name.')
  const { error } = await supabase.from('hostels').insert({ school_id: school.id, name, gender: t(fd, 'gender') === 'Male' ? 'Male' : 'Female' })
  back(slug, 'hostels', error ? (error.code === '23505' ? 'A hostel with that name already exists.' : mgmtOnly) : undefined, `${name} added. Now add its rooms and who looks after it.`)
}

export async function saveHostel(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name').slice(0, 60)
  if (!name) back(slug, 'hostels', 'Enter the hostel’s name.')
  const { data, error } = await supabase.from('hostels').update({ name, gender: t(fd, 'gender') === 'Male' ? 'Male' : 'Female' }).eq('school_id', school.id).eq('id', t(fd, 'hostel')).select('id')
  back(slug, 'hostels', error || !data?.length ? (error?.code === '23505' ? 'A hostel with that name already exists.' : mgmtOnly) : undefined, 'Hostel saved.')
}

export async function deleteHostel(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  if (t(fd, 'sure') !== 'on') back(slug, 'hostels', 'Tick the box to confirm before deleting a hostel.')
  // Bunks go first, then the hostel with its rooms, roll calls, exeats, records and messages.
  await supabase.from('hostel_allocations').delete().eq('school_id', school.id).eq('hostel_id', t(fd, 'hostel'))
  const { data, error } = await supabase.from('hostels').delete().eq('school_id', school.id).eq('id', t(fd, 'hostel')).select('id')
  back(slug, 'hostels', error || !data?.length ? mgmtOnly : undefined, 'Hostel deleted.')
}

export async function addHostelStaff(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  if (!t(fd, 'staff_id')) back(slug, 'hostels', 'No one available. Add the staff member first and give them the house master or mistress role.')
  const { error } = await supabase.from('hostel_staff').insert({ school_id: school.id, hostel_id: t(fd, 'hostel'), staff_id: t(fd, 'staff_id') })
  back(slug, 'hostels', error ? (error.code === '23505' ? 'They already look after this hostel.' : mgmtOnly) : undefined, 'Added.')
}

export async function removeHostelStaff(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { count } = await supabase.from('hostel_staff').select('staff_id', { count: 'exact', head: true }).eq('school_id', school.id).eq('hostel_id', t(fd, 'hostel'))
  if ((count ?? 0) < 2) back(slug, 'hostels', 'Every hostel needs at least one person looking after it. Add another before removing this one.')
  const { data, error } = await supabase.from('hostel_staff').delete().eq('school_id', school.id).eq('hostel_id', t(fd, 'hostel')).eq('staff_id', t(fd, 'staff_id')).select('staff_id')
  back(slug, 'hostels', error || !data?.length ? mgmtOnly : undefined)
}

export async function addRoom(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const name = t(fd, 'name').slice(0, 20)
  const beds = Math.floor(Number(t(fd, 'beds')))
  if (!name || !(beds >= 1 && beds <= 40)) back(slug, 'hostels', 'Enter the room name and its bunk spaces (1 to 40).')
  const { error } = await supabase.from('hostel_rooms').insert({ school_id: school.id, hostel_id: t(fd, 'hostel'), name, beds })
  back(slug, 'hostels', error ? (error.code === '23505' ? 'That room already exists.' : mgmtOnly) : undefined)
}

export async function removeRoom(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { count } = await supabase.from('hostel_allocations').select('student_id', { count: 'exact', head: true }).eq('school_id', school.id).eq('room_id', t(fd, 'room'))
  if (count) back(slug, 'hostels', 'Move the students out of that room first.')
  const { data, error } = await supabase.from('hostel_rooms').delete().eq('school_id', school.id).eq('id', t(fd, 'room')).select('id')
  back(slug, 'hostels', error || !data?.length ? mgmtOnly : undefined)
}

// ---------- roll call ----------
export async function saveRoll(fd: FormData) {
  const { slug, c, hostel } = await inHostel(fd, 'hroll')
  const day = /^\d{4}-\d{2}-\d{2}$/.test(t(fd, 'day')) ? t(fd, 'day') : today()
  const session = SESSIONS.includes(t(fd, 'session')) ? t(fd, 'session') : 'Night'
  const here = `hroll?hostel=${hostel.id}&day=${day}&session=${session}`
  if (day > today()) back(slug, here, 'Roll call cannot be taken for a day that has not come.')
  const rows = c.boarders.map((b) => ({ id: b.id, status: t(fd, `rl:${b.id}`) })).filter((r) => ['Present', 'Absent', 'Late'].includes(r.status))
    .map((r) => ({ hostel_id: hostel.id, day, session, student_id: r.id, school_id: c.school.id, status: r.status }))
  if (!rows.length) back(slug, here, 'Mark at least one boarder.')
  const { error } = await c.supabase.from('hostel_roll').upsert(rows)
  const absent = rows.filter((r) => r.status === 'Absent').length
  if (!error && absent) await notify({ school: c.school.id, roles: ['admin'], title: `Absent at roll call: ${hostel.name}`, body: `${rows.filter((r) => r.status === 'Absent').map((r) => { const b = c.boarders.find((x) => x.id === r.student_id); return b ? c.name(b) : '' }).filter(Boolean).join(', ')} (${session}, ${day})`, go: 'hroll' })
  back(slug, here, error ? notYours : undefined, `Roll call saved${absent ? `: ${absent} absent` : ''}.`)
}

// ---------- fee verification and check-in ----------
async function boarderIn(fd: FormData, page: string) {
  const x = await inHostel(fd, page)
  const pupil = x.c.boarders.find((b) => b.id === t(fd, 'student'))
  if (!pupil) back(x.slug, x.here, 'That student is not a boarder in this hostel.')
  if (!x.c.termId) back(x.slug, x.here, 'Set the current term first.')
  return { ...x, pupil, termId: x.c.termId }
}

export async function verifyFees(fd: FormData) {
  const { slug, c, here, pupil, termId } = await boarderIn(fd, 'hclear')
  if (!c.rent(pupil.id).ok) back(slug, here, 'This student’s hostel rent is not cleared yet.')
  const { error } = await c.supabase.from('hostel_term_status').upsert({ student_id: pupil.id, term_id: termId, school_id: c.school.id, verified_by: c.actor, verified_at: new Date().toISOString() })
  back(slug, here, error ? notYours : undefined, `${c.name(pupil)} verified.`)
}

export async function checkIn(fd: FormData) {
  const { slug, c, here, pupil, termId } = await boarderIn(fd, 'hcheck')
  const undo = t(fd, 'undo') === '1'
  if (!undo && !c.rent(pupil.id).ok) back(slug, here, 'This student’s fees are not cleared yet.')
  const { error } = await c.supabase.from('hostel_term_status').upsert({ student_id: pupil.id, term_id: termId, school_id: c.school.id, checked_in_by: undo ? null : c.actor, checked_in_at: undo ? null : new Date().toISOString() })
  back(slug, here, error ? notYours : undefined, undo ? undefined : `${c.name(pupil)} checked in.`)
}

// ---------- rooms and bunks ----------
export async function allocateBunk(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hroom')
  const pupil = c.boarders.find((b) => b.id === t(fd, 'student'))
  if (!pupil) back(slug, here, 'That student is not a boarder in this hostel.')
  if (t(fd, 'remove') === '1') {
    const { error } = await c.supabase.from('hostel_allocations').delete().eq('school_id', c.school.id).eq('student_id', pupil.id)
    back(slug, here, error ? notYours : undefined)
  }
  const rent = c.rent(pupil.id)
  if (!rent.ok) back(slug, here, c.canManage ? `Hostel rent is not paid up to ${naira(rent.need)} yet.` : 'This student’s hostel rent is not cleared yet.')
  const [roomId, bedText] = t(fd, 'bunk').split(':')
  const room = c.rooms.find((r) => r.id === roomId && r.hostel_id === hostel.id)
  const bed = Math.floor(Number(bedText))
  if (!room || !(bed >= 1 && bed <= room.beds)) back(slug, here, 'Choose a free bunk. If none is listed, this hostel is full.')
  const { error } = await c.supabase.from('hostel_allocations').upsert({ student_id: pupil.id, school_id: c.school.id, hostel_id: hostel.id, room_id: room.id, bed })
  if (!error) await notify({ school: c.school.id, roles: ['student'], users: [pupil.user_id], title: 'Your hostel bunk', body: `${hostel.name}, room ${room.name}, bunk ${bed}`, go: 'shmsg' })
  back(slug, here, error ? (error.code === '23505' ? 'Someone else has just been given that bunk. Choose another.' : notYours) : undefined, `${c.name(pupil)}: room ${room.name}, bunk ${bed}.`)
}

// ---------- exeat passes ----------
export async function applyExeat(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, gender, residence').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me || me.residence !== 'boarding') back(slug, 'sexeat', 'Exeat passes are for boarders.')
  if (await feeLock(supabase, school.id, me.id, 'exeat')) back(slug, 'sexeat', 'Exeat passes are locked until more of the school fees are paid.')
  const stamp = (k: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(t(fd, k)) ? new Date(`${t(fd, k)}:00+01:00`) : null)
  const out = stamp('leave_at')
  const home = stamp('back_at')
  if (!out || !home || home <= out) back(slug, 'sexeat', 'Choose when you leave and a later time to be back.')
  if (home.getTime() < Date.now()) back(slug, 'sexeat', 'Those times have already passed.')
  if (!t(fd, 'destination') || !t(fd, 'reason')) back(slug, 'sexeat', 'Say where you are going and why.')
  const [{ data: hostels }, { data: bunk }] = await Promise.all([
    supabase.from('hostels').select('id, gender').eq('school_id', school.id).order('created_at'),
    supabase.from('hostel_allocations').select('student_id, hostel_id').eq('student_id', me.id),
  ])
  const hostel = hostelFor(me, new Map((bunk ?? []).map((b) => [b.student_id, b])), hostels ?? [])
  if (!hostel) back(slug, 'sexeat', 'Your school has not set up your hostel yet. Ask the school admin.')
  const { error } = await supabase.from('exeats').insert({ school_id: school.id, student_id: me.id, hostel_id: hostel, leave_at: out.toISOString(), back_at: home.toISOString(), destination: t(fd, 'destination').slice(0, 120), reason: t(fd, 'reason').slice(0, 300), contact: t(fd, 'contact').slice(0, 30) || null })
  if (!error) {
    // The hostel's own staff are told. Their sign-ins are looked up by the server, because a student cannot read the staff list.
    try {
      const admin = createAdminClient()
      const { data: links } = await admin.from('hostel_staff').select('staff ( user_id )').eq('hostel_id', hostel)
      await notify({ school: school.id, roles: ['house_staff'], users: (links ?? []).map((l) => (l.staff as unknown as { user_id: string | null } | null)?.user_id), title: 'New exeat request', body: t(fd, 'reason').slice(0, 100), go: 'hexeat' })
    } catch { /* the request itself is saved */ }
  }
  back(slug, 'sexeat', error ? 'The request could not be sent. Please try again.' : undefined, 'Sent. Waiting for approval.')
}

const NEXT: Record<string, string> = { approve: 'Approved', reject: 'Rejected', left: 'Left', returned: 'Returned' }
const FROM: Record<string, string> = { approve: 'Pending', reject: 'Pending', left: 'Approved', returned: 'Left' }
export async function decideExeat(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hexeat')
  const step = t(fd, 'step')
  if (!NEXT[step]) back(slug, here, 'Choose what to do with the pass.')
  const note = t(fd, 'note').slice(0, 200)
  if (step === 'reject' && !note) back(slug, here, 'Write the reason. The student will see it.')
  const change = step === 'approve' || step === 'reject' ? { status: NEXT[step], decided_by: c.actor, note: step === 'reject' ? note : null } : { status: NEXT[step] }
  const { data, error } = await c.supabase.from('exeats').update(change).eq('school_id', c.school.id).eq('hostel_id', hostel.id).eq('id', t(fd, 'id')).eq('status', FROM[step]).select('id, student_id, destination')
  if (!error && data?.length && (step === 'approve' || step === 'reject')) {
    const { data: who } = await c.supabase.from('students').select('user_id').eq('school_id', c.school.id).eq('id', data[0].student_id).maybeSingle()
    await notify({ school: c.school.id, roles: ['student'], users: [who?.user_id], title: step === 'approve' ? 'Exeat approved' : 'Exeat not approved', body: step === 'approve' ? data[0].destination : note, go: 'sexeat' })
  }
  back(slug, here, error || !data?.length ? 'That pass has already been dealt with, or it is not in this hostel.' : undefined, step === 'approve' ? 'Approved.' : undefined)
}

// ---------- incidents and sick bay ----------
export async function recordIncident(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hinc')
  const ids = fd.getAll('student').map(String).filter((id) => c.boarders.some((b) => b.id === id))
  const details = t(fd, 'details').slice(0, 800)
  if (!ids.length || !details) back(slug, here, 'Choose at least one student and describe it.')
  const kind = t(fd, 'kind') === 'Sick bay' ? 'Sick bay' : 'Incident'
  const { error } = await c.supabase.from('hostel_incidents').insert({ school_id: c.school.id, hostel_id: hostel.id, day: today(), kind, student_ids: ids, details, action: t(fd, 'action').slice(0, 300) || null, parent_told: fd.get('parent_told') === 'on', status: kind === 'Sick bay' ? 'In sick bay' : 'Recorded', recorded_by: c.actor })
  back(slug, here, error ? notYours : undefined, 'Saved.')
}

export async function dischargeIncident(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hinc')
  const { data, error } = await c.supabase.from('hostel_incidents').update({ status: 'Discharged' }).eq('school_id', c.school.id).eq('hostel_id', hostel.id).eq('id', t(fd, 'id')).eq('status', 'In sick bay').select('id')
  back(slug, here, error || !data?.length ? notYours : undefined)
}

// ---------- messages to boarders' parents ----------
export async function sendHostelMessage(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hmsg')
  const subject = t(fd, 'subject').slice(0, 120)
  const body = t(fd, 'body').slice(0, 4000)
  if (!subject || !body) back(slug, here, 'Add a subject and a message.')
  const { error } = await c.supabase.from('hostel_messages').insert({ school_id: c.school.id, hostel_id: hostel.id, kind: MESSAGE_KINDS.includes(t(fd, 'kind')) ? t(fd, 'kind') : 'General', subject, body, sent_by: c.actor })
  if (!error) await notify({ school: c.school.id, roles: ['student'], users: c.boarders.map((b) => b.user_id), title: `${MESSAGE_KINDS.includes(t(fd, 'kind')) ? t(fd, 'kind') : 'General'}: ${subject}`, body: `From ${hostel.name}`, go: 'shmsg' })
  back(slug, here, error ? notYours : undefined, `Sent. Boarders and parents in ${hostel.name} will see it under Hostel messages.`)
}

export async function deleteHostelMessage(fd: FormData) {
  const { slug, c, here, hostel } = await inHostel(fd, 'hmsg')
  const { error } = await c.supabase.from('hostel_messages').delete().eq('school_id', c.school.id).eq('hostel_id', hostel.id).eq('id', t(fd, 'id'))
  back(slug, here, error ? notYours : undefined)
}
