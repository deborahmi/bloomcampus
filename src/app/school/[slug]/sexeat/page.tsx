import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { feeLock } from '@/lib/fees-data'
import { hostelSettings, lagos, passNo, titleFor } from '@/lib/boarding'
import { applyExeat } from '../boarding'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function MyExeat({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, gender, residence').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  const head = (<><h2>Exeat pass</h2><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</>)
  if (!me || me.residence !== 'boarding' || school.boarding_mode === 'day') return (<>{head}<div className="card">Exeat passes are for boarders.</div></>)
  const lock = await feeLock(supabase, school.id, me.id, 'exeat')
  if (lock) return (<>{head}<div className="card no" style={{ fontWeight: 400 }}><b>Locked.</b> Exeat passes open when at least {lock.need}% of the compulsory fees are paid. So far {lock.pct}% is paid.</div></>)
  const [{ data: mine }, { data: prof }] = await Promise.all([
    supabase.from('exeats').select('id, pass_no, leave_at, back_at, destination, reason, status, note').eq('student_id', me.id).order('created_at', { ascending: false }).limit(100),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  return (
    <>
      {head}
      <div className="note">Ask to leave the hostel for a short time. Your {titleFor(hostelSettings(prof?.profile), me.gender).toLowerCase()} will approve or reject it.</div>
      <form action={applyExeat} className="card">
        <input type="hidden" name="slug" value={slug} />
        <div className="row">
          <div><label htmlFor="xe-o">Leave on</label><input id="xe-o" name="leave_at" type="datetime-local" required /></div>
          <div><label htmlFor="xe-b">Back by</label><input id="xe-b" name="back_at" type="datetime-local" required /></div>
        </div>
        <label htmlFor="xe-d">Going to</label>
        <input id="xe-d" name="destination" type="text" maxLength={120} required />
        <label htmlFor="xe-r">Reason</label>
        <input id="xe-r" name="reason" type="text" maxLength={300} required />
        <label htmlFor="xe-c">Guardian phone</label>
        <input id="xe-c" name="contact" type="tel" maxLength={30} />
        <p className="hint">Times are Nigerian time.</p>
        <button className="btn">Apply</button>
      </form>
      {(mine ?? []).map((e) => (
        <div key={e.id} className="card">
          <b>{passNo(e.pass_no)}</b> · {lagos(e.leave_at)} → {lagos(e.back_at)} · <span className={e.status === 'Approved' || e.status === 'Returned' ? 'ok' : 'no'}>{e.status}</span>
          <div className="hint">{e.destination} · {e.reason}{e.note ? ` · ${e.note}` : ''}</div>
          {['Approved', 'Left', 'Returned'].includes(e.status) ? <p style={{ margin: '6px 0 0' }}><Link className="btn g" style={{ padding: '2px 10px' }} href={`/school/${slug}/exeat/${e.id}`}>View pass</Link></p> : null}
        </div>
      ))}
    </>
  )
}
