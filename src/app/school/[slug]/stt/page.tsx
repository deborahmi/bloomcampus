import { getSchool } from '@/lib/school'
import { DEFAULT_TIMES, type TimetableSettings } from '@/lib/timetable'
import { PrintButton } from '@/components/print-button'
import { TimetableGrid } from '../timetable-grid'

export default async function MyTimetable({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>My timetable</h2><div className="card">This page is for students and their parents. Staff use School Timetable.</div></>)
  const [{ data: room }, { data: saved }, { data: taught }, { data: subjects }, { data: slots }] = await Promise.all([
    supabase.from('classrooms').select('name').eq('id', me.classroom_id).maybeSingle(),
    supabase.from('timetable_settings').select('*').eq('school_id', school.id).maybeSingle(),
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('timetable_slots').select('weekday, period, class_subject_id, label').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
  ])
  const subject = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const of = new Map((taught ?? []).map((x) => [x.id, subject.get(x.subject_id) ?? 'Subject']))
  return (
    <>
      <h2>My timetable</h2>
      <div className="card">
        <b className="printonly">{school.name} · Timetable · </b><b>{room?.name ?? 'My class'}</b> <span className="noprint"><PrintButton label="🖨 Print" /></span>
        {!slots?.length ? <p className="hint">Your school has not filled in your class timetable yet.</p> : null}
        <TimetableGrid settings={(saved ?? DEFAULT_TIMES) as TimetableSettings} cell={(d, p) => {
          const slot = (slots ?? []).find((s) => s.weekday === d && s.period === p)
          return slot ? <b>{slot.label ?? of.get(slot.class_subject_id ?? '') ?? 'Subject'}</b> : <span className="hint">Free</span>
        }} />
      </div>
    </>
  )
}
