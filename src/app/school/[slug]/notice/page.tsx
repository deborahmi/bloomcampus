import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { deleteNotice, saveNotice } from '../daily'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string }> }

export default async function PortalNotices({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, canAdmin, roles, isOwner, userId } = await getSchool(slug)
  const [{ data: notices }, { data: rooms }, { data: me }, { data: fromBloom }] = await Promise.all([
    supabase.from('notices').select('id, title, body, classroom_id, expires_on, created_at').eq('school_id', school.id).order('created_at', { ascending: false }).limit(200),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('students').select('classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle(),
    supabase.from('platform_notices').select('id, title, body, audience, school_ids, expires_on, created_at').order('created_at', { ascending: false }).limit(50),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  const today = new Date().toISOString().slice(0, 10)
  // A student sees notices for everyone and for their own class, and not the expired ones.
  const list = (notices ?? []).filter((n) => (me ? (!n.classroom_id || n.classroom_id === me.classroom_id) && (!n.expires_on || n.expires_on >= today) : !q.class || n.classroom_id === q.class))
  // Notices from Bloom Campus that are meant for this school and for this person's role in it.
  const staff = isOwner || roles.some((r) => r !== 'student')
  const bloom = (fromBloom ?? []).filter((n) => (!n.school_ids || n.school_ids.includes(school.id)) && (!n.expires_on || n.expires_on >= today) && (n.audience === 'everyone' || (n.audience === 'staff' && staff) || (n.audience === 'admins' && (canAdmin || isOwner))))
  return (
    <>
      <h2>Portal Notices</h2>
      <Notice error={q.error} />
      {bloom.map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.created_at.slice(0, 10)} · From Bloom Campus</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
        </div>
      ))}
      {!me ? (
        <div className="card">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          {canManage ? (
            <p style={{ margin: '12px 0 0' }}>
              <Modal label="+ New notice" title="New notice">
                <form action={saveNotice}>
                  <input type="hidden" name="slug" value={slug} />
                  <label>Title</label>
                  <input name="title" type="text" aria-label="Title" required />
                  <label>For</label>
                  <select name="classroom_id" aria-label="For">
                    <option value="">All classes</option>
                    {(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                  <label>Notice</label>
                  <textarea name="body" rows={6} aria-label="Notice" required />
                  <label>Stop showing it to students after (optional)</label>
                  <input name="expires_on" type="date" aria-label="Expiry date" />
                  <p style={{ margin: '12px 0 0' }}><button className="btn">Post notice</button></p>
                </form>
              </Modal>
            </p>
          ) : null}
        </div>
      ) : null}
      {list.map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.created_at.slice(0, 10)} · For: {n.classroom_id ? room.get(n.classroom_id) ?? 'a class' : 'All classes'}{n.expires_on && n.expires_on < today ? ' · expired' : ''}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
          {canManage ? (
            <form action={deleteNotice} style={{ marginTop: 8 }}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="id" value={n.id} />
              <button className="lnk" aria-label={`Remove notice ${n.title}`}>✕ Remove</button>
            </form>
          ) : null}
        </div>
      ))}
      {!list.length && !bloom.length ? <div className="card hint">No notices yet.</div> : null}
    </>
  )
}
