import { notePicturePath, photoUrls } from '@/lib/photos'
import { NotePictures } from '../note-pictures'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { feeLock } from '@/lib/fees-data'
import { Modal } from '@/components/modal'

export default async function MyLessonNotes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return (<><h2>Lesson notes</h2><div className="card">This page is for students and their parents. Staff use Academics, then Lesson Notes.</div></>)
  const lock = await feeLock(supabase, school.id, me.id, 'notes')
  if (lock) {
    return (
      <>
        <h2>Lesson notes</h2>
        <div className="card">
          <b>🔒 Lesson notes are locked</b>
          <p style={{ margin: '6px 0' }}>Your school opens lesson notes once {lock.need}% of this term’s compulsory fees are paid. So far {lock.pct}% has been paid.</p>
          <Link href={`/school/${slug}/pay2`} className="btn">Pay now</Link>
        </div>
      </>
    )
  }
  const [{ data: taught }, { data: subjects }] = await Promise.all([
    supabase.from('class_subjects').select('id, subject_id').eq('school_id', school.id).eq('classroom_id', me.classroom_id),
    supabase.from('subjects').select('id, name').eq('school_id', school.id).order('name'),
  ])
  const ids = (taught ?? []).map((x) => x.id)
  const { data: notes } = ids.length ? await supabase.from('lesson_notes').select('id, class_subject_id, week, topic, body, images').in('class_subject_id', ids).order('week').order('created_at') : { data: [] }
  const pics = await photoUrls((notes ?? []).flatMap((n) => ((n.images ?? []) as string[]).filter((x) => notePicturePath(school.id, x))))
  const subjectOf = new Map((taught ?? []).map((x) => [x.id, x.subject_id]))
  const groups = (subjects ?? []).map((s) => ({ s, list: (notes ?? []).filter((n) => subjectOf.get(n.class_subject_id) === s.id) })).filter((g) => g.list.length)
  return (
    <>
      <h2>Lesson notes</h2>
      {groups.map(({ s, list }) => (
        <div key={s.id} className="card">
          <b>📁 {s.name}</b> <span className="hint">· {list.length} notes</span>
          {list.map((n) => (
            <p key={n.id} style={{ margin: '8px 0 0' }}>
              {n.week ? <span className="hint">Week {n.week} · </span> : null}{n.topic}{' '}
              <Modal label="Read" title={n.topic} className="lnk" wide><p className="hint">{s.name}{n.week ? ` · Week ${n.week}` : ''}</p><div style={{ whiteSpace: 'pre-wrap' }}>{n.body || 'No notes written yet.'}</div><NotePictures urls={((n.images ?? []) as string[]).map((x) => pics.get(x)).filter((u): u is string => !!u)} /></Modal>
            </p>
          ))}
        </div>
      ))}
      {!groups.length ? <div className="card hint">No lesson notes have been added for your class yet.</div> : null}
    </>
  )
}
