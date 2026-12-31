import { getSchool } from '@/lib/school'
import { isCompulsory, sections, type Group, type Offer } from '@/lib/registration'
import { ChoiceFields } from '@/components/choice-fields'
import { submitRegistration } from '../registration'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function SubjectRegistration({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  const top = (<><h2>Subject/stream registration</h2><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</>)
  if (!me) return (<>{top}<div className="card">This page is for students. Staff verify registrations under Academics, then Verify Subject Registration.</div></>)
  const [{ data: room }, { data: taught }, { data: subjects }, { data: groups }, { data: reg }, { data: picks }] = await Promise.all([
    supabase.from('classrooms').select('name, subject_choice, min_subjects').eq('id', me.classroom_id).maybeSingle(),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
    supabase.from('subjects').select('id, name, elective, group_id, status').eq('school_id', school.id),
    supabase.from('subject_groups').select('id, name, pick_one, sort_order').eq('school_id', school.id),
    supabase.from('subject_registrations').select('status').eq('student_id', me.id).eq('classroom_id', me.classroom_id).maybeSingle(),
    supabase.from('student_subjects').select('class_subject_id').eq('student_id', me.id),
  ])
  if (!room?.subject_choice) return (<>{top}<div className="card">Your class does not register subjects. You take every subject in {room?.name ?? 'your class'}.</div></>)
  const of = new Map((subjects ?? []).map((s) => [s.id, s]))
  const offers: Offer[] = (taught ?? []).filter((x) => of.get(x.subject_id)?.status === 'active').map((x) => ({ id: x.id, subject_id: x.subject_id, name: of.get(x.subject_id)!.name, elective: of.get(x.subject_id)!.elective, group_id: of.get(x.subject_id)!.group_id }))
  const all = (groups ?? []) as Group[]
  const verified = reg?.status === 'verified'
  if (!offers.length) return (<>{top}<div className="card">Your school has not added subjects to {room.name} yet.</div></>)
  return (
    <>
      {top}
      <div className="note">Registration is once a year: you register again when you are promoted to a new class.</div>
      <form action={submitRegistration} className="card">
        <input type="hidden" name="slug" value={slug} />
        <p style={{ margin: 0 }}>Status: <b className={verified ? 'ok' : undefined}>{verified ? 'Verified' : reg ? 'Submitted, waiting to be verified' : 'Not submitted'}</b>. {verified ? 'These are your subjects for this class. Ask your class teacher if something needs changing.' : 'Choose your subjects, then submit. Your admin, principal or class teacher will verify them.'}</p>
        <ChoiceFields list={sections(offers, all)} compulsory={offers.filter((o) => isCompulsory(o, all)).map((o) => o.id)} picked={(picks ?? []).map((p) => p.class_subject_id)} min={room.min_subjects} locked={verified} />
        {verified ? null : <p style={{ margin: '12px 0 0' }}><button className="btn">{reg ? 'Submit again' : 'Submit for verification'}</button></p>}
      </form>
    </>
  )
}
