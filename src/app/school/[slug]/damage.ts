'use server'

import { FINANCE, notify } from '@/lib/notify'
import { naira } from '@/lib/plans'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  redirect(`/school/${slug}/${page}${error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''}`)
}
const STAFF = ['admin', 'principal', 'vice_principal', 'head_teacher', 'accountant', 'teacher', 'house_staff']
const from = (fd: FormData) => (['tdmg', 'hdmg', 'dmgr'].includes(t(fd, 'page')) ? t(fd, 'page') : 'tdmg')
const money = (v: string) => { const n = Math.round(Number(v) * 100) / 100; return v !== '' && n >= 0 ? n : null }

// Any staff member reports damaged property.
export async function reportDamage(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = from(fd)
  const { supabase, school } = await getSchool(slug)
  const item = t(fd, 'item').slice(0, 120)
  if (!t(fd, 'student_id')) back(slug, page, 'Choose the student.')
  if (!item) back(slug, page, 'Say what was damaged.')
  const { error } = await supabase.from('damage_reports').insert({ school_id: school.id, student_id: t(fd, 'student_id'), item, details: t(fd, 'details').slice(0, 600) || null, cost: money(t(fd, 'cost')) })
  if (!error) await notify({ school: school.id, roles: FINANCE, title: 'Damage report to review', body: item, go: 'dmgr' })
  back(slug, page, error ? 'Only staff can report damage.' : undefined, 'Report sent. The accountant/bursar will review it.')
}

export async function withdrawDamage(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = from(fd)
  const { supabase, school } = await getSchool(slug)
  const { data, error } = await supabase.from('damage_reports').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).eq('status', 'pending').select('id')
  back(slug, page, error || !data?.length ? 'A report can only be withdrawn while it is still pending.' : undefined)
}

// The accountant/bursar or management decides: bill the student, or dismiss the report.
export async function decideDamage(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canFinance, canManage, userId } = await getSchool(slug)
  if (!canFinance && !canManage) back(slug, 'dmgr', 'Only the accountant/bursar or the school’s management can decide damage reports.')
  const { data: report } = await supabase.from('damage_reports').select('id, student_id, item, status, reported_by').eq('school_id', school.id).eq('id', t(fd, 'id')).maybeSingle()
  if (!report) back(slug, 'dmgr', 'That report was not found.')
  if (report.status !== 'pending') back(slug, 'dmgr', 'That report has already been decided.')
  const note = t(fd, 'note').slice(0, 300) || null
  if (t(fd, 'decision') !== 'bill') {
    const { error } = await supabase.from('damage_reports').update({ status: 'dismissed', decision_note: note, decided_by: userId }).eq('id', report.id).eq('status', 'pending')
    if (!error) await notify({ school: school.id, roles: STAFF, users: [report.reported_by], title: 'Damage report dismissed', body: `${report.item}${note ? `: ${note}` : ''}`, go: 'tdmg' })
    back(slug, 'dmgr', error ? 'The report could not be dismissed.' : undefined, 'Report dismissed. The student is not billed.')
  }
  if (!canFinance) back(slug, 'dmgr', 'Only the school admin or accountant/bursar can bill a student.')
  const amount = money(t(fd, 'amount'))
  if (!amount) back(slug, 'dmgr', 'Enter the amount to bill the student.')
  const [{ data: term }, { data: student }] = await Promise.all([
    supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
    supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('id', report.student_id).maybeSingle(),
  ])
  if (!term) back(slug, 'dmgr', 'Set the current term first, under Academics, then Academic Terms.')
  if (!student) back(slug, 'dmgr', 'That student is no longer in the school.')
  // A bill that belongs to this one student. It appears on their invoice and Pay fees page like any other bill.
  const { data: bill, error: billError } = await supabase.from('bills').insert({ school_id: school.id, term_id: term.id, name: `Damage: ${report.item}`.slice(0, 120), classroom_id: student.classroom_id, student_id: report.student_id, amount, compulsory: fd.get('compulsory') === 'on' }).select('id').maybeSingle()
  if (billError || !bill) back(slug, 'dmgr', 'The student could not be billed.')
  const { data: done, error } = await supabase.from('damage_reports').update({ status: 'billed', decision_note: note, decided_by: userId, bill_id: bill.id, cost: amount }).eq('id', report.id).eq('status', 'pending').select('id')
  if (error || !done?.length) {
    await supabase.from('bills').delete().eq('school_id', school.id).eq('id', bill.id)
    back(slug, 'dmgr', 'The report could not be updated, so the student was not billed.')
  }
  const { data: owner } = await supabase.from('students').select('user_id').eq('school_id', school.id).eq('id', report.student_id).maybeSingle()
  await notify(
    { school: school.id, roles: STAFF, users: [report.reported_by], title: 'Damage report billed', body: `${report.item} was approved and billed.`, go: 'tdmg' },
    { school: school.id, roles: ['student'], users: [owner?.user_id], title: 'Damage charge added to your fees', body: `${naira(amount)} for damage: ${report.item}`, go: 'pay2' },
  )
  back(slug, 'dmgr', undefined, 'The student has been billed. It now shows on their invoice.')
}
