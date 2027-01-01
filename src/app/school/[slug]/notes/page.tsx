import { NOTE_PICTURES, notePicturePath, photoUrls } from '@/lib/photos'
import { PictureInput } from '@/components/picture-input'
import { NotePictures } from '../note-pictures'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { deleteNote, saveNote } from '../school-life'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string; subject?: string }> }
type Note = { id: string; class_subject_id: string; term_id: string | null; week: number | null; topic: string; body: string; images: string[]; created_at: string }
const folder = { display: 'inline-block', width: 170, margin: '0 10px 10px 0', padding: 14, border: '1px solid var(--ln)', borderRadius: 12, background: 'var(--sf)', color: 'var(--tx)', textDecoration: 'none', verticalAlign: 'top' } as const

export default async function LessonNotes({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner, userId } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Lesson Notes</h2><div className="card">Students read their notes under My portal, then Lesson notes.</div></>)
  const [{ data: rows }, { data: rooms }, { data: taught }, { data: subjects }, { data: me }, { data: term }] = await Promise.all([
    supabase.from('lesson_notes').select('id, class_subject_id, term_id, week, topic, body, images, created_at').eq('school_id', school.id).order('week').order('created_at').limit(2000),
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('class_subjects').select('id, classroom_id, subject_id, teacher_id').eq('school_id', school.id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id).order('name'),
    supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle(),
    supabase.from('terms').select('id').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const pics = await photoUrls(((rows ?? []) as Note[]).flatMap((n) => (n.images ?? []).filter((x) => notePicturePath(school.id, x))))
  const room = new Map((rooms ?? []).map((r) => [r.id, r]))
  const cs = new Map((taught ?? []).map((x) => [x.id, x]))
  const canWrite = (x: { classroom_id: string; teacher_id: string | null }) => canManage || (!!me && (x.teacher_id === me.id || room.get(x.classroom_id)?.class_teacher_id === me.id || room.get(x.classroom_id)?.second_teacher_id === me.id))
  // Management sees every note. A teacher sees only the notes for the subjects and classes they teach.
  const notes = ((rows ?? []) as Note[]).filter((n) => canManage || canWrite(cs.get(n.class_subject_id) ?? { classroom_id: '', teacher_id: null }))
  const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name as string]))
  const mine = (taught ?? []).filter(canWrite).map((x) => ({ id: x.id, label: `${room.get(x.classroom_id)?.name ?? 'Class'} — ${subjectName.get(x.subject_id) ?? 'Subject'}` })).sort((a, b) => a.label.localeCompare(b.label))
  const taughtByMe = (taught ?? []).filter(canWrite)
  const mySubjects = (subjects ?? []).filter((s) => canManage || taughtByMe.some((x) => x.subject_id === s.id))
  const myRooms = (rooms ?? []).filter((r) => canManage || taughtByMe.some((x) => x.classroom_id === r.id))
  const inClass = notes.filter((n) => !q.class || cs.get(n.class_subject_id)?.classroom_id === q.class)
  const subject = mySubjects.find((s) => s.id === q.subject)
  const here = `notes?${new URLSearchParams({ ...(q.class ? { class: q.class } : {}), ...(q.subject ? { subject: q.subject } : {}) })}`
  const link = (p: Record<string, string | undefined>) => `/school/${slug}/notes?${new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][])}`

  const form = (note?: Note) => (
    <form action={saveNote}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="back" value={here} />
      <input type="hidden" name="term_id" value={note?.term_id ?? term?.id ?? ''} />
      {note ? <input type="hidden" name="id" value={note.id} /> : null}
      <div className="row">
        <div>
          <label>Class and subject</label>
          <select name="class_subject_id" defaultValue={note?.class_subject_id ?? mine.find((x) => cs.get(x.id)?.subject_id === q.subject && (!q.class || cs.get(x.id)?.classroom_id === q.class))?.id ?? ''} aria-label="Class and subject" required>
            {mine.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </div>
        <div>
          <label>Week</label>
          <select name="week" defaultValue={note?.week ?? 1} aria-label="Week">{Array.from({ length: 14 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select>
        </div>
      </div>
      <label>Topic</label>
      <input name="topic" type="text" defaultValue={note?.topic ?? ''} aria-label="Topic" required />
      <label>Notes</label>
      <textarea name="body" rows={12} defaultValue={note?.body ?? ''} aria-label="Notes" style={{ minHeight: 280 }} />
      {note?.images?.length ? (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '10px 0 0' }}>
          {note.images.filter((x) => pics.has(x)).map((x) => (
            <label key={x} className="chk" style={{ flexDirection: 'column', alignItems: 'flex-start', margin: 0 }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- a private picture behind a one-hour link */}
              <img src={pics.get(x)} alt="" style={{ width: 96, height: 72, objectFit: 'cover', borderRadius: 8 }} />
              <span><input type="checkbox" name="drop" value={x} /> Remove</span>
            </label>
          ))}
        </div>
      ) : null}
      <PictureInput name="pictures" max={NOTE_PICTURES - (note?.images?.length ?? 0)} label="Add pictures" />
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )

  const top = (
    <>
      <h2>Lesson Notes</h2>
      <Notice error={q.error} />
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...myRooms.map((r) => [r.id, r.name] as [string, string])]} />
          {subject && q.class ? <div><label>Search</label><TableSearch table="notes" /></div> : null}
        </div>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <Link href={link({ class: q.class })} className={subject ? 'btn g' : 'btn'}>📚 All subjects</Link>
          {subject ? <>› <Link href={link({ subject: subject.id })} className={q.class ? 'btn g' : 'btn'}>📁 {subject.name}</Link></> : null}
          {subject && q.class ? <>› <span className="btn">📁 {room.get(q.class)?.name}</span></> : null}
          {mine.length ? <Modal label="+ New note" title="New lesson note" className="btn g" wide>{form()}</Modal> : null}
        </p>
      </div>
    </>
  )

  if (!subject) {
    return (
      <>
        {top}
        <div>
          {mySubjects.map((s) => (
            <Link key={s.id} href={link({ class: q.class, subject: s.id })} style={folder}>📁 <b>{s.name}</b><br /><span className="hint">{inClass.filter((n) => cs.get(n.class_subject_id)?.subject_id === s.id).length} notes</span></Link>
          ))}
          {!mySubjects.length ? <div className="card hint">{canManage ? 'Add subjects first, under Academics, then Subjects.' : 'You have not been given a subject or class yet, so there are no lesson notes to show.'}</div> : null}
        </div>
      </>
    )
  }
  const ofSubject = notes.filter((n) => cs.get(n.class_subject_id)?.subject_id === subject.id)
  if (!q.class) {
    return (
      <>
        {top}
        <div>
          {myRooms.filter((r) => canManage || taughtByMe.some((x) => x.classroom_id === r.id && x.subject_id === subject.id)).map((r) => (
            <Link key={r.id} href={link({ class: r.id, subject: subject.id })} style={folder}>📁 <b>{r.name}</b><br /><span className="hint">{ofSubject.filter((n) => cs.get(n.class_subject_id)?.classroom_id === r.id).length} notes</span></Link>
          ))}
        </div>
      </>
    )
  }
  const list = ofSubject.filter((n) => cs.get(n.class_subject_id)?.classroom_id === q.class)
  return (
    <>
      {top}
      <div className="card">
        <div className="tw">
          <table id="notes">
            <thead><tr><th>Week</th><th>Topic</th><th>Added</th><th></th></tr></thead>
            <tbody>
              {list.map((n) => {
                const of = cs.get(n.class_subject_id)
                return (
                  <tr key={n.id} data-r>
                    <td>{n.week ? `Week ${n.week}` : '—'}</td>
                    <td>{n.topic}</td>
                    <td>{n.created_at.slice(0, 10)}</td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Modal label="Read" title={n.topic} className="lnk" wide><p className="hint">{subject.name} · {room.get(q.class!)?.name}{n.week ? ` · Week ${n.week}` : ''}</p><div style={{ whiteSpace: 'pre-wrap' }}>{n.body || 'No notes written yet.'}</div><NotePictures urls={(n.images ?? []).map((x) => pics.get(x)).filter((u): u is string => !!u)} /></Modal>
                        {of && canWrite(of) ? (
                          <>
                            <Modal label="Edit" title="Edit lesson note" className="lnk" wide>{form(n)}</Modal>
                            <form action={deleteNote}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="back" value={here} />
                              <input type="hidden" name="id" value={n.id} />
                              <button className="lnk" aria-label={`Remove ${n.topic}`}>✕</button>
                            </form>
                          </>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )
              })}
              {!list.length ? <tr><td colSpan={4} className="hint">No notes for {subject.name} in {room.get(q.class)?.name} yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
