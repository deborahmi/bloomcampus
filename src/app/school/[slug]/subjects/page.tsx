import { getSchool } from '@/lib/school'
import { btn, card, field, ghost, label } from '@/lib/ui'
import { addSubjects, deleteSubject, setSubjectStatus } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }

export default async function Subjects({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const { data: subjects } = await supabase.from('subjects').select('id, name, status').eq('school_id', school.id).order('name')
  return (
    <>
      <h1 className="text-lg font-semibold">Subjects ({subjects?.length ?? 0})</h1>
      <Notice error={error} />
      {!subjects?.length ? <p className="opacity-70">No subjects yet. Add them below.</p> : null}
      <ul className="grid gap-2 sm:grid-cols-2">
        {(subjects ?? []).map((s) => (
          <li key={s.id} className={`${card} flex items-center justify-between gap-3`}>
            <div>
              <span className="font-medium">{s.name}</span>
              {s.status === 'inactive' ? <span className="ml-2 text-xs opacity-70">Switched off</span> : null}
            </div>
            {canManage ? (
              <div className="flex gap-2">
                <form action={setSubjectStatus}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={s.id} />
                  <input type="hidden" name="status" value={s.status === 'active' ? 'inactive' : 'active'} />
                  <button className={ghost}>{s.status === 'active' ? 'Switch off' : 'Switch on'}</button>
                </form>
                <form action={deleteSubject}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={s.id} />
                  <button className={ghost}>Delete</button>
                </form>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canManage ? (
        <form action={addSubjects} className={`${card} flex flex-col gap-3`}>
          <h2 className="font-semibold">Add subjects</h2>
          <input type="hidden" name="slug" value={slug} />
          <label className={label}>
            One per line, or separated by commas
            <textarea name="names" rows={4} required placeholder={'Mathematics\nEnglish Language\nBasic Science'} className={field} />
          </label>
          <div>
            <button className={btn}>Add subjects</button>
          </div>
        </form>
      ) : null}
    </>
  )
}
