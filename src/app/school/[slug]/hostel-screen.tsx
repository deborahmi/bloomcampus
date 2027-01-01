import Link from 'next/link'
import { hostelContext } from '@/lib/boarding-data'
import { MESSAGE_KINDS, SESSIONS, lagos, passNo, today } from '@/lib/boarding'
import { naira } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { allocateBunk, checkIn, decideExeat, deleteHostelMessage, dischargeIncident, recordIncident, saveRoll, sendHostelMessage, verifyFees } from './boarding'
import { Notice } from './notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }
type Ctx = Awaited<ReturnType<typeof hostelContext>>
type Hostel = NonNullable<Ctx['current']>
type BodyProps = { c: Ctx; h: Hostel; slug: string; q: Record<string, string | undefined> }
const small = { padding: '2px 10px' }

// Every boarding screen starts the same way: who may open it, which hostel, and a line about that hostel.
function hostelScreen(page: string, title: string, Body: (p: BodyProps) => Promise<React.ReactNode>) {
  return async function Screen({ params, searchParams }: Props) {
    const { slug } = await params
    const q = await searchParams
    const c = await hostelContext(slug, q.hostel)
    const head = (<><h2>{title}</h2><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</>)
    if (c.school.boarding_mode === 'day') return (<>{head}<div className="card">This is a day school, so there is no boarding. It can be changed in School Profile.</div></>)
    if (!c.canManage && !c.isHouse) return (<>{head}<div className="card">This page is for the school’s management and house staff.</div></>)
    const h = c.current
    if (!h) return (<>{head}<div className="card">{c.canManage ? <>No hostels yet. Add one under <Link href={`/school/${slug}/hostels`}>Hostels</Link>.</> : 'You are not assigned to a hostel yet. Ask the school admin.'}</div></>)
    return (
      <>
        {head}
        <div className="note">{h.name} · {h.gender === 'Male' ? 'boys' : 'girls'} · {c.boarders.length} boarder{c.boarders.length === 1 ? '' : 's'} · {c.label}: {c.keepers(h.id).map(c.staffName).join(', ') || '—'}</div>
        {c.visible.length > 1 ? <div className="card noprint"><div className="row"><FilterSelect name="hostel" label="Hostel" shown={h.id} options={c.visible.map((x) => [x.id, x.name])} /></div></div> : null}
        {await Body({ c, h, slug, q })}
      </>
    )
  }
}
const Keys = ({ slug, h }: { slug: string; h: Hostel }) => (<><input type="hidden" name="slug" value={slug} /><input type="hidden" name="hostel" value={h.id} /></>)
const roomOf = (c: Ctx, id: string) => { const b = c.bunk.get(id); return b ? c.rooms.find((r) => r.id === b.room_id)?.name ?? '—' : '—' }
const rentText = (c: Ctx, id: string, sep: string) => { const r = c.rent(id); return !r.total ? 'No hostel rent' : c.canManage || c.canFinance ? `${naira(r.paid)}${sep}${naira(r.total)}` : r.ok ? 'Rent cleared' : 'Rent not cleared' }

// ---------- roll call ----------
export const RollCall = hostelScreen('hroll', 'Roll call', async ({ c, h, slug, q }) => {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(q.day ?? '') ? q.day! : today()
  const session = SESSIONS.includes(q.session ?? '') ? q.session! : 'Night'
  const now = new Date().toISOString()
  const [{ data: marks }, { data: recent }, { data: away }] = await Promise.all([
    c.supabase.from('hostel_roll').select('student_id, status').eq('hostel_id', h.id).eq('day', day).eq('session', session),
    c.supabase.from('hostel_roll').select('day, session, status').eq('hostel_id', h.id).order('day', { ascending: false }).limit(2000),
    c.supabase.from('exeats').select('student_id').eq('hostel_id', h.id).in('status', ['Approved', 'Left']).lte('leave_at', now).gte('back_at', now),
  ])
  const mark = new Map((marks ?? []).map((m) => [m.student_id, m.status]))
  const out = new Set((away ?? []).map((e) => e.student_id))
  const sums = new Map<string, { present: number; absent: number }>()
  for (const r of recent ?? []) {
    const k = `${r.day} ${r.session}`
    const s = sums.get(k) ?? { present: 0, absent: 0 }
    if (r.status === 'Present') s.present++
    if (r.status === 'Absent') s.absent++
    sums.set(k, s)
  }
  return (
    <>
      <form method="get" className="card" data-stay>
        <input type="hidden" name="hostel" value={h.id} />
        <div className="row">
          <div><label htmlFor="rc-d">Date</label><input id="rc-d" name="day" type="date" defaultValue={day} max={today()} /></div>
          <div><label htmlFor="rc-s">Session</label><select id="rc-s" name="session" defaultValue={session}>{SESSIONS.map((s) => <option key={s}>{s}</option>)}</select></div>
          <div style={{ alignSelf: 'end' }}><button className="btn g">Show</button></div>
        </div>
      </form>
      <form action={saveRoll} className="card">
        <Keys slug={slug} h={h} />
        <input type="hidden" name="day" value={day} />
        <input type="hidden" name="session" value={session} />
        <b>{session} roll call · {new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</b>
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th>Room</th><th>Present</th><th>Absent</th><th>Late</th></tr></thead>
            <tbody>
              {c.boarders.map((b) => (
                <tr key={b.id}>
                  <td>{c.name(b)}{out.has(b.id) ? <span className="no"> On exeat</span> : null}</td>
                  <td>{roomOf(c, b.id)}</td>
                  {['Present', 'Absent', 'Late'].map((x) => <td key={x}><input type="radio" name={`rl:${b.id}`} value={x} defaultChecked={mark.get(b.id) === x} aria-label={`${c.name(b)} ${x}`} /></td>)}
                </tr>
              ))}
              {!c.boarders.length ? <tr><td colSpan={5}>No boarders yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
        <p style={{ margin: '12px 0 0' }}><button className="btn">Save roll call</button></p>
        <p className="hint">{sums.size ? `Recent: ${[...sums].slice(0, 4).map(([k, s]) => `${k}: ${s.present} present, ${s.absent} absent`).join(' · ')}` : 'No roll calls saved yet.'}</p>
      </form>
    </>
  )
})

// ---------- fee clearance ----------
export const FeeClearance = hostelScreen('hclear', 'Boarding fee clearance', async ({ c, h, slug }) => {
  const { data: rows } = c.termId ? await c.supabase.from('hostel_term_status').select('student_id, verified_by').eq('term_id', c.termId) : { data: [] }
  const verified = new Map((rows ?? []).filter((r) => r.verified_by).map((r) => [r.student_id, r.verified_by as string]))
  return (
    <div className="card">
      <div className="tw">
        <table>
          <thead><tr><th>Name</th><th>Compulsory fees paid</th><th>Hostel rent</th><th>Cleared for boarding</th><th>Verified</th></tr></thead>
          <tbody>
            {c.boarders.map((b) => {
              const ok = c.rent(b.id).ok
              return (
                <tr key={b.id}>
                  <td>{c.name(b)}</td><td>{c.pct(b.id)}%</td><td>{rentText(c, b.id, ' of ')}</td>
                  <td><span className={ok ? 'ok' : 'no'}>{ok ? 'Cleared' : 'Not cleared'}</span></td>
                  <td>{verified.has(b.id) ? `✓ ${verified.get(b.id)}` : ok ? <form action={verifyFees}><Keys slug={slug} h={h} /><input type="hidden" name="student" value={b.id} /><button className="btn g" style={small}>Verify</button></form> : <span className="hint">—</span>}</td>
                </tr>
              )
            })}
            {!c.boarders.length ? <tr><td colSpan={5}>No boarders yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  )
})

// ---------- check-in ----------
export const CheckIn = hostelScreen('hcheck', 'Check-in', async ({ c, h, slug }) => {
  const { data: rows } = c.termId ? await c.supabase.from('hostel_term_status').select('student_id, checked_in_at').eq('term_id', c.termId) : { data: [] }
  const done = new Map((rows ?? []).filter((r) => r.checked_in_at).map((r) => [r.student_id, r.checked_in_at as string]))
  return (
    <div className="card">
      <p style={{ margin: '0 0 8px' }}>Checked in this term: <b>{c.boarders.filter((b) => done.has(b.id)).length}</b> of <b>{c.boarders.length}</b></p>
      <div className="tw">
        <table>
          <thead><tr><th>Name</th><th>Room</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {c.boarders.map((b) => {
              const ok = c.rent(b.id).ok
              const at = done.get(b.id)
              return (
                <tr key={b.id}>
                  <td>{c.name(b)}</td><td>{roomOf(c, b.id)}</td>
                  <td>{at ? <span className="ok">Checked in {lagos(at)}</span> : <span className="no">{ok ? 'Not yet' : 'Fees not cleared'}</span>}</td>
                  <td>{at || ok ? <form action={checkIn}><Keys slug={slug} h={h} /><input type="hidden" name="student" value={b.id} />{at ? <input type="hidden" name="undo" value="1" /> : null}<button className={at ? 'btn g' : 'btn'} style={small}>{at ? 'Undo' : 'Check in'}</button></form> : null}</td>
                </tr>
              )
            })}
            {!c.boarders.length ? <tr><td colSpan={4}>No boarders yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  )
})

// ---------- rooms and bunks ----------
export const RoomsBunks = hostelScreen('hroom', 'Rooms & bunks', async ({ c, h, slug }) => {
  const rooms = c.rooms.filter((r) => r.hostel_id === h.id)
  const most = Math.max(0, ...rooms.map((r) => r.beds))
  const taken = new Map([...c.bunk.values()].filter((b) => b.hostel_id === h.id).map((b) => [`${b.room_id}:${b.bed}`, b.student_id]))
  const who = new Map(c.boarders.map((b) => [b.id, c.name(b)]))
  const free = (except?: string) => rooms.flatMap((r) => Array.from({ length: r.beds }, (_, i) => i + 1).filter((bed) => { const t = taken.get(`${r.id}:${bed}`); return !t || t === except }).map((bed) => [`${r.id}:${bed}`, `${r.name} · bunk ${bed}`] as [string, string]))
  return (
    <>
      <div className="card">
        <b>Rooms</b>
        {!rooms.length ? <p className="hint">This hostel has no rooms yet.{c.canManage ? ' Add them under Hostels.' : ' Ask the school admin to add them.'}</p> : (
          <div className="tw">
            <table>
              <thead><tr><th>Room</th>{Array.from({ length: most }, (_, i) => <th key={i}>Bunk {i + 1}</th>)}</tr></thead>
              <tbody>
                {rooms.map((r) => (
                  <tr key={r.id}>
                    <td><b>{r.name}</b></td>
                    {Array.from({ length: most }, (_, i) => { const t = taken.get(`${r.id}:${i + 1}`); return <td key={i}>{i + 1 > r.beds ? '' : t ? who.get(t) ?? 'Taken' : <span className="hint">free</span>}</td> })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead><tr><th>Name</th><th>Hostel rent</th><th>Allocation</th><th></th></tr></thead>
            <tbody>
              {c.boarders.map((b) => {
                const a = c.bunk.get(b.id)
                const ok = c.rent(b.id).ok
                const list = free(b.id)
                return (
                  <tr key={b.id}>
                    <td>{c.name(b)}</td>
                    <td><span className={ok ? 'ok' : 'no'}>{rentText(c, b.id, ' / ')}</span></td>
                    <td>{a ? `${roomOf(c, b.id)}, bunk ${a.bed}` : <span className="hint">Not allocated</span>}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {ok ? (
                        <Modal label={a ? 'Move' : 'Allocate'} title="Allocate a bunk" className="btn g">
                          <form action={allocateBunk}>
                            <Keys slug={slug} h={h} />
                            <input type="hidden" name="student" value={b.id} />
                            <p><b>{c.name(b)}</b> · {h.name}</p>
                            <label htmlFor={`bk-${b.id}`}>Free bunk</label>
                            <select id={`bk-${b.id}`} name="bunk" defaultValue={a ? `${a.room_id}:${a.bed}` : ''} required>
                              {!list.length ? <option value="">No free bunks</option> : null}
                              {list.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
                            </select>
                            <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
                          </form>
                        </Modal>
                      ) : <span className="hint">Rent first</span>}
                      {a ? <form action={allocateBunk} style={{ display: 'inline', marginLeft: 6 }}><Keys slug={slug} h={h} /><input type="hidden" name="student" value={b.id} /><input type="hidden" name="remove" value="1" /><button className="btn g" style={small}>Remove</button></form> : null}
                    </td>
                  </tr>
                )
              })}
              {!c.boarders.length ? <tr><td colSpan={4}>No boarders yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
})

// ---------- exeat passes ----------
export const ExeatPasses = hostelScreen('hexeat', 'Exeat passes', async ({ c, h, slug }) => {
  const [{ data: list }, { data: pupils }] = await Promise.all([
    c.supabase.from('exeats').select('id, pass_no, student_id, leave_at, back_at, destination, reason, contact, status, note').eq('hostel_id', h.id).order('created_at', { ascending: false }).limit(300),
    c.supabase.from('students').select('id, first_name, surname').eq('school_id', c.school.id).limit(5000),
  ])
  const who = new Map((pupils ?? []).map((p) => [p.id, c.name(p)]))
  const step = (id: string, value: string, text: string, cls = 'btn g') => (<form action={decideExeat} style={{ display: 'inline' }}><Keys slug={slug} h={h} /><input type="hidden" name="id" value={id} /><input type="hidden" name="step" value={value} /><button className={cls} style={small}>{text}</button></form>)
  return (
    <div className="card">
      <div className="tw">
        <table>
          <thead><tr><th>Pass</th><th>Student</th><th>Leave → back</th><th>Going to / reason</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {(list ?? []).map((e) => (
              <tr key={e.id}>
                <td>{passNo(e.pass_no)}</td>
                <td>{who.get(e.student_id) ?? 'Student'}</td>
                <td>{lagos(e.leave_at)} → {lagos(e.back_at)}</td>
                <td>{e.destination}<div className="hint">{e.reason}{e.contact ? ` · guardian ${e.contact}` : ''}</div></td>
                <td>{e.status}{e.note ? <div className="hint">{e.note}</div> : null}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {e.status === 'Pending' ? (
                    <>
                      {step(e.id, 'approve', 'Approve', 'btn')}{' '}
                      <Modal label="Reject" title={`Reject exeat ${passNo(e.pass_no)}`} className="btn g">
                        <form action={decideExeat}>
                          <Keys slug={slug} h={h} /><input type="hidden" name="id" value={e.id} /><input type="hidden" name="step" value="reject" />
                          <label htmlFor={`xr-${e.id}`}>Reason (the student will see it)</label>
                          <input id={`xr-${e.id}`} name="note" type="text" maxLength={200} required />
                          <p style={{ margin: '12px 0 0' }}><button className="btn">Reject</button></p>
                        </form>
                      </Modal>
                    </>
                  ) : e.status === 'Approved' ? step(e.id, 'left', 'Mark left') : e.status === 'Left' ? step(e.id, 'returned', 'Mark returned') : null}
                  {['Approved', 'Left', 'Returned'].includes(e.status) ? <> <Link className="btn g" style={small} href={`/school/${slug}/exeat/${e.id}`}>Pass</Link></> : null}
                </td>
              </tr>
            ))}
            {!list?.length ? <tr><td colSpan={6}>No exeat requests yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </div>
  )
})

// ---------- incidents and sick bay ----------
export const Incidents = hostelScreen('hinc', 'Incidents & sick bay', async ({ c, h, slug }) => {
  const [{ data: list }, { data: pupils }] = await Promise.all([
    c.supabase.from('hostel_incidents').select('id, day, kind, student_ids, details, action, parent_told, status').eq('hostel_id', h.id).order('created_at', { ascending: false }).limit(300),
    c.supabase.from('students').select('id, first_name, surname').eq('school_id', c.school.id).limit(5000),
  ])
  const who = new Map((pupils ?? []).map((p) => [p.id, c.name(p)]))
  return (
    <>
      <div className="card">
        <Modal label="+ Record an incident or sick bay visit" title="Record" wide>
          <form action={recordIncident}>
            <Keys slug={slug} h={h} />
            <label htmlFor="in-t">Type</label>
            <select id="in-t" name="kind" defaultValue="Incident"><option>Incident</option><option>Sick bay</option></select>
            <label>Students</label>
            <div className="card" style={{ maxHeight: 160, overflow: 'auto' }}>
              {c.boarders.map((b) => <label key={b.id} className="chk"><input type="checkbox" name="student" value={b.id} /> {c.name(b)}</label>)}
              {!c.boarders.length ? <span className="hint">No boarders in this hostel yet.</span> : null}
            </div>
            <label htmlFor="in-d">What happened / symptoms</label>
            <textarea id="in-d" name="details" rows={3} maxLength={800} required />
            <label htmlFor="in-a">Action taken / treatment</label>
            <input id="in-a" name="action" type="text" maxLength={300} />
            <label className="chk"><input type="checkbox" name="parent_told" /> Parent has been told</label>
            <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
          </form>
        </Modal>
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead><tr><th>Date</th><th>Type</th><th>Students</th><th>Details</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {(list ?? []).map((x) => (
                <tr key={x.id}>
                  <td>{x.day}</td><td>{x.kind}</td>
                  <td>{(x.student_ids as string[]).map((id) => who.get(id) ?? 'Student').join(', ')}</td>
                  <td>{x.details}{x.action ? <div className="hint">{x.action}</div> : null}</td>
                  <td>{x.status}{x.parent_told ? <span className="hint"> · parent told</span> : null}</td>
                  <td>{x.status === 'In sick bay' ? <form action={dischargeIncident}><Keys slug={slug} h={h} /><input type="hidden" name="id" value={x.id} /><button className="btn g" style={small}>Discharge</button></form> : null}</td>
                </tr>
              ))}
              {!list?.length ? <tr><td colSpan={6}>Nothing recorded yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
})

// ---------- messages to boarders' parents ----------
export const ParentMessages = hostelScreen('hmsg', 'Parent messages', async ({ c, h, slug }) => {
  const { data: list } = await c.supabase.from('hostel_messages').select('id, kind, subject, body, sent_by, created_at').eq('hostel_id', h.id).order('created_at', { ascending: false }).limit(200)
  return (
    <>
      <form action={sendHostelMessage} className="card">
        <Keys slug={slug} h={h} />
        <b>Send to the parents of boarders in {h.name}</b>
        <label htmlFor="hm-t">Type</label>
        <select id="hm-t" name="kind" defaultValue="General">{MESSAGE_KINDS.map((k) => <option key={k}>{k}</option>)}</select>
        <label htmlFor="hm-s">Subject</label>
        <input id="hm-s" name="subject" type="text" maxLength={120} required />
        <label htmlFor="hm-b">Message</label>
        <textarea id="hm-b" name="body" rows={6} maxLength={4000} required />
        <p style={{ margin: '12px 0 0' }}><button className="btn">Send</button></p>
      </form>
      {(list ?? []).map((m) => (
        <div key={m.id} className="card">
          <b>{m.kind}: {m.subject}</b> <span className="hint">· {lagos(m.created_at)} · {m.sent_by}</span>
          <div style={{ lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{m.body}</div>
          <form action={deleteHostelMessage} style={{ marginTop: 6 }}><Keys slug={slug} h={h} /><input type="hidden" name="id" value={m.id} /><button className="btn g" style={small}>Delete</button></form>
        </div>
      ))}
      {!list?.length ? <div className="card hint">No messages sent yet.</div> : null}
    </>
  )
})
