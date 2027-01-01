import { hostelContext } from '@/lib/boarding-data'
import { titleFor } from '@/lib/boarding'
import { addHostel, addHostelStaff, addRoom, deleteHostel, removeHostelStaff, removeRoom, saveHostel, saveHostelRules } from '../boarding'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }
const small = { padding: '2px 10px' }

export default async function Hostels({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const c = await hostelContext(slug)
  const head = (<><h2>Hostels</h2><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</>)
  if (c.school.boarding_mode === 'day') return (<>{head}<div className="card">This is a day school, so there is no boarding. It can be changed in School Profile.</div></>)
  if (!c.canManage) return (<>{head}<div className="card">Only the school’s management sets up hostels.</div></>)
  const { data: house } = await c.supabase.from('memberships').select('user_id').eq('school_id', c.school.id).eq('role', 'house_staff').eq('status', 'active')
  const houseUsers = new Set((house ?? []).map((m) => m.user_id))
  const available = c.staff.filter((s) => s.status === 'active' && s.user_id && houseUsers.has(s.user_id))
  const s = c.settings
  return (
    <>
      {head}
      <div className="note">Set up your boarding houses, their rooms and bunks, and who looks after each one. Every hostel needs at least one {s.f} (girls) or {s.m} (boys). They stay on the staff list.</div>
      <form action={saveHostelRules} className="card">
        <input type="hidden" name="slug" value={slug} />
        <b>Names and rules</b>
        <div className="row">
          <div><label htmlFor="hl-f">Title for a woman</label><input id="hl-f" name="f" type="text" maxLength={40} defaultValue={s.f} /></div>
          <div><label htmlFor="hl-m">Title for a man</label><input id="hl-m" name="m" type="text" maxLength={40} defaultValue={s.m} /></div>
        </div>
        <div className="row">
          <div><label htmlFor="hl-v">Room allocation opens when the hostel rent paid is at least</label><input id="hl-v" name="val" type="number" min={0} step="0.01" defaultValue={s.val} /></div>
          <div><label htmlFor="hl-t">measured in</label><select id="hl-t" name="type" defaultValue={s.type}><option value="amount">Naira (₦)</option><option value="percent">Percent of the rent</option></select></div>
        </div>
        <p className="hint">Use your own words for the titles, for example “Hostel mother” or “Dormitory master”. Hostel rent is any bill ticked as hostel rent under Bills.</p>
        <button className="btn g">Save names and rules</button>
      </form>
      {c.hostels.map((h) => {
        const keepers = c.keepers(h.id)
        const rooms = c.rooms.filter((r) => r.hostel_id === h.id)
        const free = available.filter((a) => !keepers.some((k) => k.id === a.id))
        const label = titleFor(s, h.gender)
        const Keys = () => (<><input type="hidden" name="slug" value={slug} /><input type="hidden" name="hostel" value={h.id} /></>)
        return (
          <div key={h.id} className="card">
            <form action={saveHostel}>
              <Keys />
              <div className="row">
                <div><label htmlFor={`hn-${h.id}`}>Hostel name</label><input id={`hn-${h.id}`} name="name" type="text" maxLength={60} defaultValue={h.name} required /></div>
                <div><label htmlFor={`hg-${h.id}`}>For</label><select id={`hg-${h.id}`} name="gender" defaultValue={h.gender}><option value="Female">Girls</option><option value="Male">Boys</option></select></div>
                <div style={{ alignSelf: 'end' }}><button className="btn g">Save</button></div>
              </div>
            </form>
            <p style={{ margin: '14px 0 4px' }}><b>{label}</b> {!keepers.length ? <span className="no">⚠ Needs at least one {label}</span> : null}</p>
            {keepers.map((k) => (
              <form key={k.id} action={removeHostelStaff} style={{ display: 'inline-block', margin: '0 10px 6px 0' }}>
                <Keys /><input type="hidden" name="staff_id" value={k.id} />
                {c.staffName(k)} <button className="btn g" style={small} aria-label={`Remove ${c.staffName(k)}`}>✕</button>
              </form>
            ))}
            <form action={addHostelStaff} className="row" style={{ alignItems: 'end' }}>
              <Keys />
              <div>
                <label htmlFor={`hs-${h.id}`}>Add from staff with the house master or mistress role</label>
                <select id={`hs-${h.id}`} name="staff_id" defaultValue="">
                  {!free.length ? <option value="">No one available</option> : null}
                  {free.map((a) => <option key={a.id} value={a.id}>{c.staffName(a)}</option>)}
                </select>
              </div>
              <div><button className="btn g">+ Add {label}</button></div>
            </form>
            <p style={{ margin: '14px 0 4px' }}><b>Rooms and bunks</b></p>
            <div className="tw">
              <table>
                <thead><tr><th>Room</th><th>Bunk spaces</th><th>Taken</th><th></th></tr></thead>
                <tbody>
                  {rooms.map((r) => (
                    <tr key={r.id}>
                      <td>{r.name}</td><td>{r.beds}</td><td>{[...c.bunk.values()].filter((b) => b.room_id === r.id).length}</td>
                      <td><form action={removeRoom}><Keys /><input type="hidden" name="room" value={r.id} /><button className="btn g" style={small}>Remove</button></form></td>
                    </tr>
                  ))}
                  {!rooms.length ? <tr><td colSpan={4}>No rooms yet.</td></tr> : null}
                </tbody>
              </table>
            </div>
            <form action={addRoom} className="row" style={{ alignItems: 'end' }}>
              <Keys />
              <div><label htmlFor={`hr-${h.id}`}>New room</label><input id={`hr-${h.id}`} name="name" type="text" maxLength={20} placeholder="e.g. R4" required /></div>
              <div><label htmlFor={`hb-${h.id}`}>Bunk spaces</label><input id={`hb-${h.id}`} name="beds" type="number" min={1} max={40} defaultValue={4} required /></div>
              <div><button className="btn g">+ Add room</button></div>
            </form>
            <form action={deleteHostel} style={{ marginTop: 16, borderTop: '1px solid var(--ln)', paddingTop: 10 }}>
              <Keys />
              <label className="chk"><input type="checkbox" name="sure" /> Yes, delete {h.name} with its rooms, roll calls, exeats, records and messages</label>
              <button className="btn g">Delete this hostel</button>
            </form>
          </div>
        )
      })}
      <form action={addHostel} className="card">
        <input type="hidden" name="slug" value={slug} />
        <b>Add a hostel</b>
        <div className="row" style={{ alignItems: 'end' }}>
          <div><label htmlFor="nh-n">Hostel name</label><input id="nh-n" name="name" type="text" maxLength={60} placeholder="e.g. Rose House" required /></div>
          <div><label htmlFor="nh-g">For</label><select id="nh-g" name="gender" defaultValue="Female"><option value="Female">Girls</option><option value="Male">Boys</option></select></div>
          <div><button className="btn">+ Add hostel</button></div>
        </div>
      </form>
    </>
  )
}
