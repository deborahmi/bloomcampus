import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { termName } from '@/lib/plans'
import { deleteNewsletter, saveNewsletter } from '../school-life'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; term?: string }> }
type Letter = { id: string; term_id: string | null; title: string; body: string; issue_date: string; audience: string; author: string | null }
const FOR: Record<string, string> = { all: 'All parents', nursery_primary: 'Nursery & Primary parents', secondary: 'Secondary parents' }

export default async function Newsletter({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Newsletter</h2><div className="card">Parents and students read newsletters under My portal, then Newsletter.</div></>)
  const { data: terms } = await supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false })
  const term = (terms ?? []).find((x) => x.id === q.term) ?? (terms ?? []).find((x) => x.is_current) ?? terms?.[0]
  const { data } = term ? await supabase.from('newsletters').select('id, term_id, title, body, issue_date, audience, author').eq('school_id', school.id).eq('term_id', term.id).order('issue_date', { ascending: false }).limit(200) : { data: [] }
  const form = (n?: Letter) => (
    <form action={saveNewsletter}>
      <input type="hidden" name="slug" value={slug} />
      {n ? <input type="hidden" name="id" value={n.id} /> : null}
      <label>Term</label>
      <select name="term_id" defaultValue={n?.term_id ?? term?.id ?? ''} aria-label="Term" required>{(terms ?? []).map((x) => <option key={x.id} value={x.id}>{termName(x)}</option>)}</select>
      <label>Title</label>
      <input name="title" type="text" defaultValue={n?.title ?? ''} aria-label="Title" required />
      <div className="row">
        <div><label>Date</label><input name="issue_date" type="date" defaultValue={n?.issue_date ?? new Date().toISOString().slice(0, 10)} aria-label="Date" /></div>
        <div>
          <label>For</label>
          <select name="audience" defaultValue={n?.audience ?? 'all'} aria-label="For">{Object.entries(FOR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        </div>
      </div>
      <label>Message</label>
      <textarea name="body" rows={10} defaultValue={n?.body ?? ''} aria-label="Message" required />
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )
  return (
    <>
      <h2>Newsletter</h2>
      <Notice error={q.error} />
      <div className="note">Newsletters are kept term by term and appear in the parent portal. The school admin, principal, vice principal and head teacher can write them.</div>
      <div className="card"><div className="row"><FilterSelect name="term" label="Term" shown={term?.id} options={(terms ?? []).map((x) => [x.id, termName(x)])} /></div></div>
      {canManage ? <div className="card"><Modal label="+ New newsletter" title="New newsletter" wide>{form()}</Modal></div> : null}
      {((data ?? []) as Letter[]).map((n) => (
        <div key={n.id} className="card">
          <b>{n.title}</b> <span className="hint">· {n.issue_date} · For: {FOR[n.audience] ?? n.audience}{n.author ? ` · ${n.author}` : ''}</span>
          <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{n.body}</p>
          {canManage ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8 }}>
              <Modal label="Edit" title="Edit newsletter" className="lnk" wide>{form(n)}</Modal>
              <form action={deleteNewsletter}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={n.id} />
                <button className="lnk" aria-label={`Remove ${n.title}`}>✕</button>
              </form>
            </div>
          ) : null}
        </div>
      ))}
      {!data?.length ? <div className="card hint">{term ? `No newsletters for ${termName(term)} yet.` : 'Set the current term under Academic Terms first.'}</div> : null}
    </>
  )
}
