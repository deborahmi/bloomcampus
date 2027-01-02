import { FEATURE_MIN, planAllows } from '@/lib/plan-features'
import { getSchool } from '@/lib/school'
import { TAGS, templatesFor } from '@/lib/letters'
import { Modal } from '@/components/modal'
import { Notice } from '../notice'
import { TemplateForm } from './template-form'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function LettersAndDocuments({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, userId, isOwner } = await getSchool(slug)
  const own = isOwner || planAllows(school.plan, FEATURE_MIN.ownDocuments)
  if (!canManage) return (<><h2>Letters &amp; Documents</h2><div className="card">Only the school’s management can write and issue letters.</div></>)
  const [{ data: rows }, { data: staff }, { data: students }, { data: rooms }] = await Promise.all([
    supabase.from('doc_templates').select('id, key, title, audience, body').eq('school_id', school.id).order('title'),
    supabase.from('staff').select('id, user_id, title, first_name, surname, position').eq('school_id', school.id).eq('status', 'active').order('surname'),
    supabase.from('students').select('id, first_name, surname, classroom_id').eq('school_id', school.id).eq('status', 'active').order('surname').order('first_name').limit(5000),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id),
  ])
  const list = templatesFor(rows ?? [])
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  const me = (staff ?? []).find((s) => s.user_id === userId)
  const today = new Date().toISOString().slice(0, 10)
  return (
    <>
      <h2>Letters &amp; Documents</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">These are your school’s own templates. Edit the wording once, and every letter is filled in automatically. You can also write new ones.</div>
      {own ? <p><Modal label="+ New document" title="New document" wide><TemplateForm slug={slug} id="" title="" body="" tags={TAGS} audience="staff" isNew /></Modal></p> : <p className="hint">🔒 Writing your own documents is part of the Standard plan. The four standard documents can still be edited and issued.</p>}
      {list.map((tpl) => {
        const toStudent = tpl.audience === 'student'
        return (
          <div key={tpl.id} className="card">
            <b>{tpl.title}</b> <span className="hint">· for {tpl.note ?? (toStudent ? 'Students and pupils' : 'Staff members')}{tpl.key && tpl.edited ? ' · your own wording' : ''}</span>
            <p style={{ margin: '10px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Modal label="Edit template" title={`Edit: ${tpl.title}`} className="btn g" wide><TemplateForm slug={slug} id={tpl.id} title={tpl.title} body={tpl.body} tags={TAGS} audience={tpl.audience} standard={!!tpl.key} edited={tpl.edited} /></Modal>
              <Modal label={toStudent ? 'Issue to a student' : 'Issue to a staff member'} title={`Issue: ${tpl.title}`} className="btn">
                <form method="get" action={`/school/${slug}/docs/${tpl.id}`}>
                  <label htmlFor={`to-${tpl.id}`}>{toStudent ? 'Student' : 'Staff member'}</label>
                  <select id={`to-${tpl.id}`} name="to" required defaultValue="">
                    <option value="" disabled>Choose…</option>
                    {toStudent
                      ? (students ?? []).map((s) => <option key={s.id} value={s.id}>{s.first_name} {s.surname} — {room.get(s.classroom_id) ?? '—'}</option>)
                      : (staff ?? []).map((s) => <option key={s.id} value={s.id}>{s.title ? `${s.title}. ` : ''}{s.first_name} {s.surname} — {s.position}</option>)}
                  </select>
                  <div className="row">
                    <div><label htmlFor={`sg-${tpl.id}`}>Signed by</label><input id={`sg-${tpl.id}`} name="signer" type="text" maxLength={80} defaultValue={me ? `${me.title ? `${me.title}. ` : ''}${me.first_name} ${me.surname}` : ''} /></div>
                    <div><label htmlFor={`st-${tpl.id}`}>Their title</label><input id={`st-${tpl.id}`} name="signerTitle" type="text" maxLength={80} defaultValue={me?.position ?? 'Principal'} /></div>
                  </div>
                  {toStudent
                    ? <><label htmlFor={`rs-${tpl.id}`}>Resumption date (for {'{{resume}}'})</label><input id={`rs-${tpl.id}`} name="resume" type="date" /></>
                    : <><label htmlFor={`sd-${tpl.id}`}>Start date (for {'{{start}}'})</label><input id={`sd-${tpl.id}`} name="start" type="date" defaultValue={today} /></>}
                  <p style={{ margin: '12px 0 0' }}><button className="btn">Preview</button></p>
                </form>
              </Modal>
            </p>
          </div>
        )
      })}
    </>
  )
}
