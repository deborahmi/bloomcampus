import { requireOwner } from '@/lib/auth'
import { Modal } from '@/components/modal'
import { deleteNotice, postNotice } from '../actions'

const AUDIENCE: Record<string, string> = { everyone: 'Everyone (staff, students and parents)', staff: 'Staff only', admins: 'School admins only' }

export default async function PortalNotices({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const q = await searchParams
  const supabase = await requireOwner()
  const [{ data: notices }, { data: schools }] = await Promise.all([
    supabase.from('platform_notices').select('id, title, body, audience, school_ids, expires_on, created_at').order('created_at', { ascending: false }),
    supabase.from('schools').select('id, name, branch_name').order('name'),
  ])
  const name = new Map((schools ?? []).map((s) => [s.id, s.branch_name ? `${s.name} (${s.branch_name})` : s.name]))
  const today = new Date().toISOString().slice(0, 10)
  return (
    <>
      <h2>Portal Notices</h2>
      {q.error ? <p role="alert" className="card no">{q.error}</p> : null}
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Only you post portal notices. Send one to every school or to chosen schools, and to everyone, staff only or school admins only. Schools can read them but cannot post.</div>
      <div className="card">
        <Modal label="+ New notice" title="New notice" wide>
          <form action={postNotice}>
            <label htmlFor="pn-t">Title</label>
            <input id="pn-t" name="title" type="text" required />
            <label htmlFor="pn-b">Message</label>
            <textarea id="pn-b" name="body" rows={6} required />
            <label htmlFor="pn-a">Who sees it</label>
            <select id="pn-a" name="audience" defaultValue="everyone">
              {Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
              <legend style={{ fontWeight: 600 }}>Schools</legend>
              <p className="hint" style={{ margin: '2px 0 6px' }}>Tick none to send it to every school, including schools that join later.</p>
              <div style={{ maxHeight: 180, overflow: 'auto' }}>
                {(schools ?? []).map((s) => <label key={s.id} className="chk"><input type="checkbox" name="schools" value={s.id} /> {name.get(s.id)}</label>)}
              </div>
            </fieldset>
            <label htmlFor="pn-e">Stop showing it after (optional)</label>
            <input id="pn-e" name="expires_on" type="date" min={today} />
            <p style={{ margin: '12px 0 0' }}><button className="btn">Post notice</button></p>
          </form>
        </Modal>
      </div>
      {(notices ?? []).map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.created_at.slice(0, 10)} · {AUDIENCE[n.audience] ?? n.audience} · {n.school_ids ? (n.school_ids as string[]).map((id) => name.get(id) ?? 'a removed school').join(', ') : 'All schools'}{n.expires_on && n.expires_on < today ? ' · expired' : ''}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
          <form action={deleteNotice} style={{ marginTop: 8 }}>
            <input type="hidden" name="id" value={n.id} />
            <button className="lnk" aria-label={`Remove notice ${n.title}`}>✕ Remove</button>
          </form>
        </div>
      ))}
      {!notices?.length ? <div className="card hint">No notices yet.</div> : null}
    </>
  )
}
