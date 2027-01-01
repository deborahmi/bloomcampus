import { getSchool } from '@/lib/school'
import { DAYS, DEFAULT_TIMES, describe, periodsFor, type TimetableSettings } from '@/lib/timetable'
import { FilterSelect } from '@/components/filter-select'
import { PrintButton } from '@/components/print-button'
import { saveTimes, saveTimetable, setActivityForAll } from '../academics'
import { Notice } from '../notice'
import { TimetableGrid } from '../timetable-grid'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string }> }

export default async function SchoolTimetable({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, userId } = await getSchool(slug)
  const [{ data: rooms }, { data: saved }, { data: taught }, { data: subjects }, { data: staff }, { data: slots }] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('timetable_settings').select('*').eq('school_id', school.id).maybeSingle(),
    supabase.from('class_subjects').select('id, classroom_id, subject_id, teacher_id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id),
    supabase.from('staff').select('id, user_id, title, surname, first_name').eq('school_id', school.id),
    supabase.from('timetable_slots').select('classroom_id, weekday, period, class_subject_id, label').eq('school_id', school.id),
  ])
  const settings = (saved ?? DEFAULT_TIMES) as TimetableSettings
  const activities: string[] = (saved?.activities as string[] | undefined) ?? ['Assembly', 'Clubs', 'Debate', 'Fellowship', 'Quiz', 'Sports']
  const most = Math.max(periodsFor(settings, 1).length, periodsFor(settings, 5).length)
  const me = (staff ?? []).find((s) => s.user_id === userId)
  const mine = q.class === 'mine' && !!me
  const room = mine ? undefined : rooms?.find((r) => r.id === q.class) ?? rooms?.[0]
  if (!rooms?.length) return (<><h2>School Timetable</h2><div className="card">Add classrooms first, under Academics, then Classrooms.</div></>)
  const subject = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const person = new Map((staff ?? []).map((s) => [s.id, `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`]))
  const roomName = new Map(rooms.map((r) => [r.id, r.name]))
  const cs = new Map((taught ?? []).map((x) => [x.id, x]))
  const inRoom = (taught ?? []).filter((x) => x.classroom_id === room?.id).map((x) => ({ id: x.id, label: subject.get(x.subject_id) ?? 'Subject' })).sort((a, b) => a.label.localeCompare(b.label))
  const at = (roomId: string, d: number, p: number) => (slots ?? []).find((s) => s.classroom_id === roomId && s.weekday === d && s.period === p)
  // A teacher cannot be in two classes in the same period.
  const clashes = room ? (slots ?? []).filter((s) => s.classroom_id === room.id).flatMap((s) => {
    const teacher = cs.get(s.class_subject_id ?? '')?.teacher_id
    if (!teacher) return []
    return (slots ?? []).filter((o) => o.classroom_id !== room.id && o.weekday === s.weekday && o.period === s.period && cs.get(o.class_subject_id ?? '')?.teacher_id === teacher)
      .map((o) => `${person.get(teacher) ?? 'A teacher'} is also in ${roomName.get(o.classroom_id) ?? 'another class'} on ${DAYS[s.weekday - 1]}, period ${s.period}.`)
  }) : []
  const options: [string, string][] = [...(me ? [['mine', 'My periods'] as [string, string]] : []), ...rooms.map((r) => [r.id, r.name] as [string, string])]
  return (
    <>
      <h2>School Timetable</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="card noprint">
        <div className="row">
          <FilterSelect name="class" label="Class" options={me && !q.class ? [[room?.id ?? '', room?.name ?? ''], ...options.filter(([v]) => v !== room?.id)] : options} />
        </div>
      </div>
      {canManage ? (
        <form action={saveTimes} className="card noprint">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="class" value={room?.id ?? ''} />
          <b>Period times</b>
          <p className="hint" style={{ margin: '4px 0 0' }}>Set these once for the whole school. Every period’s time is worked out for you.</p>
          <div className="row">
            <div><label htmlFor="t1">First period starts</label><input id="t1" name="first_period" type="time" defaultValue={settings.first_period.slice(0, 5)} required /></div>
            <div><label htmlFor="t2">Period length, Monday to Thursday (minutes)</label><input id="t2" name="period_minutes" type="number" min={10} max={180} defaultValue={settings.period_minutes} required /></div>
            <div><label htmlFor="t3">Period length, Friday (minutes)</label><input id="t3" name="friday_minutes" type="number" min={10} max={180} defaultValue={settings.friday_minutes} required /></div>
          </div>
          <div className="row">
            <div><label htmlFor="t0">Assembly before the first period (minutes, 0 for none)</label><input id="t0" name="assembly_minutes" type="number" min={0} max={120} defaultValue={settings.assembly_minutes ?? 0} /></div>
            <div><label htmlFor="t4f">Friday break comes after period (0 for none)</label><input id="t4f" name="friday_break_after" type="number" min={0} max={20} defaultValue={settings.friday_break_after ?? settings.long_break_after} /></div>
          </div>
          <div className="row">
            <div><label htmlFor="t4">Long break comes after period, Monday to Thursday (0 for none)</label><input id="t4" name="long_break_after" type="number" min={0} max={20} defaultValue={settings.long_break_after} /></div>
            <div><label htmlFor="t5">Long break length (minutes)</label><input id="t5" name="long_break_minutes" type="number" min={0} max={180} defaultValue={settings.long_break_minutes} /></div>
            <div><label htmlFor="t6">Short break comes after period (0 for none)</label><input id="t6" name="short_break_after" type="number" min={0} max={20} defaultValue={settings.short_break_after} /></div>
            <div><label htmlFor="t7">Short break length (minutes)</label><input id="t7" name="short_break_minutes" type="number" min={0} max={180} defaultValue={settings.short_break_minutes} /></div>
          </div>
          <div className="row">
            <div><label htmlFor="t8">Monday to Thursday closes</label><input id="t8" name="closes" type="time" defaultValue={settings.closes.slice(0, 5)} required /></div>
            <div><label htmlFor="t9">Friday closes</label><input id="t9" name="friday_closes" type="time" defaultValue={settings.friday_closes.slice(0, 5)} required /></div>
          </div>
          <label htmlFor="t10">Activities you can put in a period (separate with commas)</label>
          <input id="t10" name="activities" type="text" defaultValue={activities.join(', ')} />
          <p className="hint" style={{ margin: '10px 0' }}>Monday to Thursday: {describe(settings, 1)}.<br />Friday: {describe(settings, 5)}.</p>
          <button className="btn g">Save period times</button>
        </form>
      ) : null}
      {canManage ? (
        <form action={setActivityForAll} className="card noprint">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="class" value={room?.id ?? ''} />
          <b>An activity for the whole school</b>
          <p className="hint" style={{ margin: '4px 0 0' }}>For a fixed day and time, such as debate, fellowship, clubs or quiz. It goes into that period for every class at once.</p>
          <div className="row">
            <div>
              <label htmlFor="a1">Activity</label>
              <select id="a1" name="activity">{activities.map((a) => <option key={a}>{a}</option>)}</select>
            </div>
            <div>
              <label htmlFor="a2">Day</label>
              <select id="a2" name="weekday">{DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
            </div>
            <div>
              <label htmlFor="a3">Period</label>
              <select id="a3" name="period">{Array.from({ length: most }, (_, i) => <option key={i} value={i + 1}>Period {i + 1}</option>)}</select>
            </div>
          </div>
          <p style={{ margin: '12px 0 0' }}><button className="btn g">Put it in every class</button></p>
        </form>
      ) : null}
      {clashes.length ? (
        <div className="card no noprint" role="alert" style={{ fontWeight: 400 }}>
          <b>Teacher clashes to fix</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18, listStyle: 'disc' }}>{[...new Set(clashes)].map((c) => <li key={c}>{c}</li>)}</ul>
        </div>
      ) : null}
      {mine && me ? (
        <div className="card">
          <b className="printonly">{school.name} · </b><b>My periods{me ? `: ${person.get(me.id)}` : ''}</b> <span className="noprint"><PrintButton label="🖨 Print" /></span>
          <TimetableGrid settings={settings} cell={(d, p) => {
            const hits = (slots ?? []).filter((s) => s.weekday === d && s.period === p && cs.get(s.class_subject_id ?? '')?.teacher_id === me.id)
            return hits.length ? hits.map((h) => <div key={h.classroom_id}><b>{subject.get(cs.get(h.class_subject_id ?? '')?.subject_id ?? '') ?? 'Subject'}</b><br />{roomName.get(h.classroom_id)}</div>) : <span className="hint">Free</span>
          }} />
        </div>
      ) : room ? (
        <form action={saveTimetable} className="card">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="class" value={room.id} />
          <b className="printonly">{school.name} · Timetable · </b><b>{room.name}</b> <span className="noprint"><PrintButton label="🖨 Print" /></span>
          {canManage && !inRoom.length ? <p className="hint">This class has no subjects yet. Open the classroom and add its subjects first.</p> : null}
          <TimetableGrid settings={settings} cell={(d, p) => {
            const slot = at(room.id, d, p)
            const link = slot?.class_subject_id ? cs.get(slot.class_subject_id) : undefined
            if (!canManage && slot?.label) return <b>{slot.label}</b>
            if (!canManage) return link ? <><b>{subject.get(link.subject_id) ?? 'Subject'}</b>{link.teacher_id ? <><br /><span className="hint">{person.get(link.teacher_id)}</span></> : null}</> : <span className="hint">Free</span>
            return (
              <>
                <b className="printonly">{slot?.label ?? (link ? subject.get(link.subject_id) ?? 'Subject' : '—')}<br /></b>
                <select className="noprint" name={`slot:${d}:${p}`} defaultValue={slot?.label ? `act:${slot.label}` : slot?.class_subject_id ?? ''} aria-label={`${DAYS[d - 1]} period ${p}`} style={{ padding: 6, fontSize: 13 }}>
                  <option value="">—</option>
                  {inRoom.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  <optgroup label="Activities">
                    {[...new Set([...activities, ...(slot?.label ? [slot.label] : [])])].map((a) => <option key={a} value={`act:${a}`}>{a}</option>)}
                  </optgroup>
                </select>
                {link?.teacher_id ? <span className="hint">{person.get(link.teacher_id)}</span> : null}
              </>
            )
          }} />
          {canManage ? <p className="noprint" style={{ margin: '12px 0 0' }}><button className="btn">Save timetable for {room.name}</button></p> : null}
        </form>
      ) : null}
    </>
  )
}
