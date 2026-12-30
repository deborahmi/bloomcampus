import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { btn, card, field, ghost, label } from '@/lib/ui'
import { addClass, deleteClass } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }

export default async function Classes({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: classes }, { data: staff }] = await Promise.all([
    supabase.from('classrooms').select('id, name, level, stream, class_teacher_id').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('staff').select('id, surname, first_name').eq('school_id', school.id).eq('status', 'active').order('surname'),
  ])
  const teacher = new Map((staff ?? []).map((s) => [s.id, `${s.surname} ${s.first_name}`]))
  return (
    <>
      <h1 className="text-lg font-semibold">Classes</h1>
      <Notice error={error} />
      {!classes?.length ? <p className="opacity-70">No classes yet. Add the first one below.</p> : null}
      <ul className="flex flex-col gap-3">
        {(classes ?? []).map((c) => (
          <li key={c.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <div className="font-medium">{c.name}</div>
              <div className="text-sm capitalize opacity-70">
                {c.level}
                {c.stream ? ` · ${c.stream}` : ''} · class teacher: {teacher.get(c.class_teacher_id) ?? 'not set'}
              </div>
            </div>
            <div className="flex gap-2">
              <Link href={`/school/${slug}/classes/${c.id}`} className={ghost}>
                Subjects and teachers
              </Link>
              {canManage ? (
                <form action={deleteClass}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={c.id} />
                  <button className={ghost}>Delete</button>
                </form>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      {canManage ? (
        <form action={addClass} className={`${card} grid gap-3 sm:grid-cols-3`}>
          <h2 className="font-semibold sm:col-span-3">Add a class</h2>
          <input type="hidden" name="slug" value={slug} />
          <label className={label}>
            Class name
            <input name="name" placeholder="JSS 1A" required className={field} />
          </label>
          <label className={label}>
            Level
            <select name="level" className={`${field} capitalize`}>
              {school.levels.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Stream (optional)
            <input name="stream" placeholder="Science" className={field} />
          </label>
          <label className={label}>
            Position in lists
            <input name="sort_order" type="number" defaultValue={(classes?.length ?? 0) + 1} className={field} />
          </label>
          <label className={label}>
            Class teacher (optional)
            <select name="class_teacher_id" className={field}>
              <option value="">Not set</option>
              {(staff ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.surname} {s.first_name}</option>
              ))}
            </select>
          </label>
          <div className="sm:col-span-3">
            <button className={btn}>Add class</button>
          </div>
        </form>
      ) : null}
    </>
  )
}
