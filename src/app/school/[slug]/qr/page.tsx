import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { FilterSelect } from '@/components/filter-select'
import { saveRegister, saveTimeBook } from '../daily'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; tab?: string; day?: string; class?: string }> }

export default async function LogBook({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>QR LogBook</h2><div className="card">You do not have access to this page.</div></>)
  const today = new Date().toISOString().slice(0, 10)
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? '') ? q.day! : today
  const tab = q.tab === 'staff' && canManage ? 'staff' : 'students'
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>QR LogBook</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  const [{ data: everyRoom }, { data: times }] = await Promise.all([
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('timetable_settings').select('first_period').eq('school_id', school.id).maybeSingle(),
  ])
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const start = (times?.first_period ?? '08:00').slice(0, 5)
  const room = rooms?.find((r) => r.id === q.class) ?? rooms?.[0]
  const link = (t: string) => `/school/${slug}/qr?${new URLSearchParams({ tab: t, day, ...(room ? { class: room.id } : {}) })}`
  const head = (
    <>
      <h2>QR LogBook</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Staff time book and student attendance, filled by QR scans at the gate or classroom. You can also mark them here by hand.</div>
      <div className="card">
        <form method="get" className="row" style={{ alignItems: 'end' }}>
          <input type="hidden" name="tab" value={tab} />
          {room ? <input type="hidden" name="class" value={room.id} /> : null}
          <div><label htmlFor="qd">Date</label><input id="qd" name="day" type="date" defaultValue={day} max={today} /></div>
          <div><button className="btn g">Show this date</button></div>
        </form>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {canManage ? <Link href={link('staff')} className={tab === 'staff' ? 'btn' : 'btn g'}>Staff time book</Link> : null}
          <Link href={link('students')} className={tab === 'students' ? 'btn' : 'btn g'}>Student attendance</Link>
          <Link href={`/school/${slug}/scan`} className="btn g">📷 Scan QR codes</Link>
        </p>
      </div>
    </>
  )
  if (tab === 'staff') {
    const [{ data: staff }, { data: marks }] = await Promise.all([
      supabase.from('staff').select('id, title, surname, first_name, position').eq('school_id', school.id).eq('status', 'active').order('surname'),
      supabase.from('staff_attendance').select('staff_id, time_in, time_out').eq('school_id', school.id).eq('day', day),
    ])
    const got = new Map((marks ?? []).map((m) => [m.staff_id, m]))
    const present = (staff ?? []).filter((s) => got.get(s.id)?.time_in)
    const late = present.filter((s) => got.get(s.id)!.time_in!.slice(0, 5) > start)
    const hours = (a?: string | null, b?: string | null) => (a && b ? `${Math.round(((Number(b.slice(0, 2)) * 60 + Number(b.slice(3, 5)) - Number(a.slice(0, 2)) * 60 - Number(a.slice(3, 5))) / 60) * 10) / 10}` : '—')
    return (
      <>
        {head}
        <form action={saveTimeBook} className="card">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="day" value={day} />
          <p style={{ margin: 0 }}>Present: <b>{present.length}</b> · Late (after {start}): <b>{late.length}</b> · Absent: <b>{(staff?.length ?? 0) - present.length}</b></p>
          <div className="tw">
            <table>
              <thead><tr><th>Staff</th><th>Position</th><th>Time in</th><th>Time out</th><th>Hours</th><th>Status</th></tr></thead>
              <tbody>
                {(staff ?? []).map((s) => {
                  const m = got.get(s.id)
                  const who = `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`
                  return (
                    <tr key={s.id}>
                      <td>{who}</td>
                      <td>{s.position}</td>
                      <td><input name={`in:${s.id}`} type="time" defaultValue={m?.time_in?.slice(0, 5) ?? ''} aria-label={`Time in for ${who}`} style={{ width: 130 }} /></td>
                      <td><input name={`out:${s.id}`} type="time" defaultValue={m?.time_out?.slice(0, 5) ?? ''} aria-label={`Time out for ${who}`} style={{ width: 130 }} /></td>
                      <td>{hours(m?.time_in, m?.time_out)}</td>
                      <td>{m?.time_in ? (m.time_in.slice(0, 5) > start ? <span className="no">Late</span> : <span className="ok">On time</span>) : 'Absent'}</td>
                    </tr>
                  )
                })}
                {!staff?.length ? <tr><td colSpan={6} className="hint">No staff yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
          {staff?.length ? <p style={{ margin: '12px 0 0' }}><button className="btn">Save time book</button></p> : null}
        </form>
      </>
    )
  }
  if (!room) return (<>{head}<div className="card">Add classrooms first.</div></>)
  const [{ data: students }, { data: marks }] = await Promise.all([
    supabase.from('students').select('id, surname, first_name').eq('school_id', school.id).eq('classroom_id', room.id).eq('status', 'active').order('surname').order('first_name'),
    supabase.from('attendance').select('student_id, status').eq('school_id', school.id).eq('day', day),
  ])
  const got = new Map((marks ?? []).map((m) => [m.student_id, m.status as string]))
  const inClass = (students ?? []).map((s) => got.get(s.id))
  const n = (status: string) => inClass.filter((x) => x === status).length
  const marked = inClass.some(Boolean)
  return (
    <>
      {head}
      <div className="card"><FilterSelect name="class" label="Class" options={(rooms ?? []).map((r) => [r.id, r.name] as [string, string])} /></div>
      <form action={saveRegister} className="card">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="day" value={day} />
        <input type="hidden" name="class" value={room.id} />
        <p style={{ margin: 0 }}><b>{room.name}</b> · {day} · {marked ? <>Present: <b>{n('present')}</b> · Late: <b>{n('late')}</b> · Absent: <b>{n('absent')}</b></> : <span className="hint">not marked yet; everyone starts as Present</span>}</p>
        <div className="tw">
          <table>
            <thead><tr><th>Student</th><th>Present</th><th>Late</th><th>Absent</th></tr></thead>
            <tbody>
              {(students ?? []).map((s) => {
                const who = `${s.first_name} ${s.surname}`
                return (
                  <tr key={s.id}>
                    <td>{who}</td>
                    {['present', 'late', 'absent'].map((status) => (
                      <td key={status}><input type="radio" name={`m:${s.id}`} value={status} defaultChecked={(got.get(s.id) ?? 'present') === status} aria-label={`${who}: ${status}`} /></td>
                    ))}
                  </tr>
                )
              })}
              {!students?.length ? <tr><td colSpan={4} className="hint">No active students in this class.</td></tr> : null}
            </tbody>
          </table>
        </div>
        {students?.length ? <p style={{ margin: '12px 0 0' }}><button className="btn">Save register</button></p> : null}
      </form>
    </>
  )
}
