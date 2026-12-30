import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { btn, card, field, ghost, label } from '@/lib/ui'
import { addClassSubject, removeClassSubject, setSubjectTeacher, updateClass } from '../../actions'
import { Notice } from '../../notice'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string }> }

export default async function ClassDetail({ params, searchParams }: Props) {
  const { slug, id } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: room }, { data: staff }, { data: subjects }, { data: taught }] = await Promise.all([
    supabase.from('classrooms').select('id, name, class_teacher_id, second_teacher_id').eq('school_id', school.id).eq('id', id).maybeSingle(),
    supabase.from('staff').select('id, surname, first_name').eq('school_id', school.id).eq('status', 'active').order('surname'),
    supabase.from('subjects').select('id, name').eq('school_id', school.id).eq('status', 'active').order('name'),
    supabase.from('class_subjects').select('id, subject_id, teacher_id').eq('classroom_id', id),
  ])
  if (!room) redirect(`/school/${slug}/classes`)
  const subjectName = new Map((subjects ?? []).map((s) => [s.id, s.name]))
  const inClass = new Set((taught ?? []).map((x) => x.subject_id))
  const notYet = (subjects ?? []).filter((s) => !inClass.has(s.id))
  const rows = [...(taught ?? [])].sort((a, b) => (subjectName.get(a.subject_id) ?? '').localeCompare(subjectName.get(b.subject_id) ?? ''))
  const staffOptions = (
    <>
      <option value="">Not set</option>
      {(staff ?? []).map((s) => (
        <option key={s.id} value={s.id}>{s.surname} {s.first_name}</option>
      ))}
    </>
  )
  return (
    <>
      <div className="flex items-center gap-3">
        <Link href={`/school/${slug}/classes`} className={ghost}>Back to classes</Link>
        <h1 className="text-lg font-semibold">{room.name}</h1>
      </div>
      <Notice error={error} />
      {canManage ? (
        <form action={updateClass} className={`${card} grid gap-3 sm:grid-cols-3`}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={room.id} />
          <label className={label}>
            Class teacher
            <select name="class_teacher_id" defaultValue={room.class_teacher_id ?? ''} className={field}>{staffOptions}</select>
          </label>
          <label className={label}>
            Second class teacher
            <select name="second_teacher_id" defaultValue={room.second_teacher_id ?? ''} className={field}>{staffOptions}</select>
          </label>
          <div className="sm:mt-6">
            <button className={ghost}>Save teachers</button>
          </div>
        </form>
      ) : null}
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Subjects in this class ({rows.length})</h2>
        {!rows.length ? <p className="opacity-70">No subjects yet.</p> : null}
        <ul className="flex flex-col gap-2">
          {rows.map((r) => (
            <li key={r.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
              <div className="font-medium">{subjectName.get(r.subject_id) ?? 'Subject (switched off)'}</div>
              {canManage ? (
                <div className="flex flex-wrap gap-2">
                  <form action={setSubjectTeacher} className="flex gap-2">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="classroom_id" value={room.id} />
                    <input type="hidden" name="id" value={r.id} />
                    <select name="teacher_id" defaultValue={r.teacher_id ?? ''} aria-label="Subject teacher" className="rounded-lg border px-2 py-1.5 text-sm">{staffOptions}</select>
                    <button className={ghost}>Save</button>
                  </form>
                  <form action={removeClassSubject}>
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="classroom_id" value={room.id} />
                    <input type="hidden" name="id" value={r.id} />
                    <button className={ghost}>Remove</button>
                  </form>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      {canManage && notYet.length ? (
        <form action={addClassSubject} className={`${card} flex flex-col gap-3`}>
          <h2 className="font-semibold">Add subjects to this class</h2>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="classroom_id" value={room.id} />
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {notYet.map((s) => (
              <label key={s.id} className="flex items-center gap-2">
                <input type="checkbox" name="subject_id" value={s.id} /> {s.name}
              </label>
            ))}
          </div>
          <label className={`${label} max-w-xs`}>
            Teacher for the ticked subjects (optional)
            <select name="teacher_id" className={field}>{staffOptions}</select>
          </label>
          <div>
            <button className={btn}>Add to class</button>
          </div>
        </form>
      ) : null}
      {canManage && !subjects?.length ? (
        <p className="opacity-70">
          Add the school&apos;s subjects first on the <Link href={`/school/${slug}/subjects`} className="underline">Subjects</Link> page.
        </p>
      ) : null}
    </>
  )
}
