'use server'

import { getSchool } from '@/lib/school'
import { parseQr } from '@/lib/qr'

export type ScanResult = { ok: boolean; name?: string; line: string; repeat?: boolean }
const now = () => {
  const d = new Date()
  return { day: d.toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }), time: d.toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' }) }
}

// One scan at the gate or the classroom door. A student is marked present (or late) for today; a member of
// staff is clocked in or out. The database decides who is allowed to record it.
export async function recordScan(slug: string, code: string, direction: 'in' | 'out'): Promise<ScanResult> {
  const { supabase, school, userId, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return { ok: false, line: 'Only staff can scan.' }
  const what = parseQr(String(code).slice(0, 80))
  if (!what) return { ok: false, line: 'That is not a Bloom Campus code.' }
  const { day, time } = now()
  if (what.kind === 'student') {
    const { data: s } = await supabase.from('students').select('id, first_name, surname, status').eq('school_id', school.id).eq('id', what.id).maybeSingle()
    if (!s) return { ok: false, line: 'That student is not in this school, or not in your class.' }
    const name = `${s.first_name} ${s.surname}`
    if (s.status !== 'active') return { ok: false, name, line: 'This student is marked as inactive.' }
    if (direction === 'out') return { ok: true, name, line: 'Students are only marked in. Nothing was changed.' }
    const { data: had } = await supabase.from('attendance').select('status').eq('student_id', s.id).eq('day', day).maybeSingle()
    if (had && had.status !== 'absent') return { ok: true, repeat: true, name, line: `Already marked ${had.status} today. Nothing was changed.` }
    const { data: times } = await supabase.from('timetable_settings').select('first_period').eq('school_id', school.id).maybeSingle()
    const status = time > (times?.first_period ?? '08:00').slice(0, 5) ? 'late' : 'present'
    const { data, error } = await supabase.from('attendance').upsert({ student_id: s.id, day, school_id: school.id, status, marked_by: userId }, { onConflict: 'student_id,day' }).select('student_id')
    if (error || !data?.length) return { ok: false, name, line: 'Only this student’s class teacher or the school’s management can mark them.' }
    return { ok: true, name, line: status === 'late' ? `Late · ${time}` : `Present · ${time}` }
  }
  const { data: p } = await supabase.from('staff').select('id, title, first_name, surname, status').eq('school_id', school.id).eq('id', what.id).maybeSingle()
  if (!p) return { ok: false, line: 'That staff member is not in this school.' }
  const name = `${p.title ? `${p.title}. ` : ''}${p.first_name} ${p.surname}`
  if (p.status !== 'active') return { ok: false, name, line: 'This staff member is marked as inactive.' }
  const { data: row } = await supabase.from('staff_attendance').select('time_in, time_out').eq('staff_id', p.id).eq('day', day).maybeSingle()
  const denied = 'Only the school’s management can keep the staff time book.'
  if (direction === 'in') {
    if (row?.time_in) return { ok: true, repeat: true, name, line: `Already clocked in at ${row.time_in.slice(0, 5)}. Nothing was changed.` }
    const { data, error } = await supabase.from('staff_attendance').upsert({ staff_id: p.id, day, school_id: school.id, time_in: time, time_out: row?.time_out ?? null }, { onConflict: 'staff_id,day' }).select('staff_id')
    return error || !data?.length ? { ok: false, name, line: denied } : { ok: true, name, line: `In · ${time}` }
  }
  if (!row?.time_in) return { ok: false, name, line: 'Not clocked in today, so there is nothing to clock out of.' }
  if (row.time_out) return { ok: true, repeat: true, name, line: `Already clocked out at ${row.time_out.slice(0, 5)}. Nothing was changed.` }
  if (time <= row.time_in.slice(0, 5)) return { ok: false, name, line: 'Clocked in less than a minute ago.' }
  const { data, error } = await supabase.from('staff_attendance').update({ time_out: time }).eq('school_id', school.id).eq('staff_id', p.id).eq('day', day).select('staff_id')
  return error || !data?.length ? { ok: false, name, line: denied } : { ok: true, name, line: `Out · ${time}` }
}
