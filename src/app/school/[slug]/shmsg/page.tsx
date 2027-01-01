import { getSchool } from '@/lib/school'
import { hostelFor, lagos } from '@/lib/boarding'

export default async function HostelMessages({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, gender, residence').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me || me.residence !== 'boarding' || school.boarding_mode === 'day') return (<><h2>Hostel messages</h2><div className="card">These messages are for boarders.</div></>)
  const [{ data: hostels }, { data: bunks }] = await Promise.all([
    supabase.from('hostels').select('id, name, gender').eq('school_id', school.id).order('created_at'),
    supabase.from('hostel_allocations').select('student_id, hostel_id, room_id, bed').eq('student_id', me.id),
  ])
  const bunk = bunks?.[0]
  const hostelId = hostelFor(me, new Map((bunks ?? []).map((b) => [b.student_id, b])), hostels ?? [])
  const [{ data: list }, { data: room }] = await Promise.all([
    hostelId ? supabase.from('hostel_messages').select('id, kind, subject, body, created_at').eq('hostel_id', hostelId).order('created_at', { ascending: false }).limit(100) : Promise.resolve({ data: [] as { id: string; kind: string; subject: string; body: string; created_at: string }[] }),
    bunk ? supabase.from('hostel_rooms').select('name').eq('id', bunk.room_id).maybeSingle() : Promise.resolve({ data: null }),
  ])
  const hostel = (hostels ?? []).find((h) => h.id === hostelId)
  return (
    <>
      <h2>Hostel messages</h2>
      {bunk ? <div className="card"><b>Your bunk:</b> {hostel?.name}, room {room?.name ?? '—'}, bunk {bunk.bed}</div> : null}
      {(list ?? []).map((m) => (
        <div key={m.id} className="card">
          <b>{m.kind}: {m.subject}</b> <span className="hint">· {lagos(m.created_at)}</span>
          <div style={{ lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{m.body}</div>
        </div>
      ))}
      {!list?.length ? <div className="card hint">No messages yet.</div> : null}
    </>
  )
}
