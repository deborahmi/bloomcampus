import { planGate } from '../../plan-gate'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { fill, templatesFor } from '@/lib/letters'
import { fullAddress } from '@/lib/colour'
import { logoUrl } from '@/lib/logo'
import { naira } from '@/lib/plans'
import { PERIOD, SECTION } from '@/lib/payroll'
import { PrintButton } from '@/components/print-button'
import { LetterSheet } from './letter-sheet'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ to?: string; signer?: string; signerTitle?: string; resume?: string; start?: string }> }
const longDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '')
const LEVEL: Record<string, string> = { nursery: 'Nursery', primary: 'Primary', secondary: 'Secondary' }

export default async function IssueLetter({ params, searchParams }: Props) {
  const { slug, id } = await params
  const q = await searchParams
  const list = `/school/${slug}/docs`
  const { supabase, school, canManage } = await getSchool(slug)
  const gate = await planGate(slug, 'Letters and documents')
  if (gate) return gate
  if (!canManage || !q.to) redirect(list)
  const [{ data: rows }, { data: prof }, { data: term }] = await Promise.all([
    supabase.from('doc_templates').select('id, key, title, audience, body').eq('school_id', school.id),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
    supabase.from('terms').select('session_year').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const tpl = templatesFor(rows ?? []).find((x) => x.id === id)
  if (!tpl) redirect(list)
  const p = (prof?.profile ?? {}) as Record<string, unknown>
  const v = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
  const today = new Date().toISOString().slice(0, 10)
  const values: Record<string, string> = { school: school.name, address: fullAddress(p), date: longDate(today), year: today.slice(0, 4), signer: (q.signer ?? '').slice(0, 80), signerTitle: (q.signerTitle ?? '').slice(0, 80), session: term ? `${term.session_year}/${term.session_year + 1}` : '' }
  let forWhom = ''
  if (tpl.audience === 'student') {
    const { data: s } = await supabase.from('students').select('first_name, other_name, surname, gender, date_of_birth, admission_no, classroom_id, parents ( name )').eq('school_id', school.id).eq('id', q.to).maybeSingle()
    if (!s) redirect(list)
    const { data: room } = await supabase.from('classrooms').select('name, level').eq('id', s.classroom_id).maybeSingle()
    const parent = (Array.isArray(s.parents) ? s.parents[0] : s.parents) as { name: string } | null
    forWhom = [s.first_name, s.other_name, s.surname].filter(Boolean).join(' ')
    Object.assign(values, { name: forWhom, gender: s.gender ?? '', dob: longDate(s.date_of_birth ?? ''), class: room?.name ?? '', level: LEVEL[room?.level ?? ''] ?? '', admno: s.admission_no, guardian: parent?.name ?? '', resume: longDate(q.resume ?? '') })
  } else {
    const { data: s } = await supabase.from('staff').select('id, title, first_name, surname, position, section').eq('school_id', school.id).eq('id', q.to).maybeSingle()
    if (!s) redirect(list)
    // Salary is only readable by the admin and accountant; for anyone else the tag is left as a blank to fill in.
    const { data: pay } = await supabase.from('staff_pay').select('salary, pay_period').eq('school_id', school.id).eq('staff_id', s.id).maybeSingle()
    forWhom = `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`
    Object.assign(values, { name: forWhom, position: s.position, section: SECTION[s.section] ?? s.section, start: longDate(q.start ?? ''), salary: pay?.salary ? `${naira(pay.salary)} per ${(PERIOD[pay.pay_period] ?? pay.pay_period).toLowerCase()}` : '' })
  }
  return (
    <>
      <div className="noprint">
        <h2>{tpl.title}</h2>
        <p><Link href={list}>← All letters and documents</Link></p>
        <div className="note">Filled in for {forWhom}. A line of underscores marks a detail that was not on record; fill it in by hand or in the box below.</div>
        <p><PrintButton label="🖨 Print" /> <span className="hint">To save it as a file, choose “Save as PDF” in the print window.</span></p>
      </div>
      <LetterSheet start={fill(tpl.body, values)} head={{ school: school.name, tagline: v('tag'), address: fullAddress(p), contact: [v('phone'), v('email')].filter(Boolean).join(' · '), logo: logoUrl(p) }} />
    </>
  )
}
