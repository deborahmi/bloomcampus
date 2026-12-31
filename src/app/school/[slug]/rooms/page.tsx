import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { TableSearch } from '@/components/table-search'
import { addClass, deleteClass } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function Classrooms({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: classes }, { data: staff }] = await Promise.all([
    supabase.from('classrooms').select('id, name, level, stream, class_teacher_id, second_teacher_id').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('staff').select('id, title, surname, first_name').eq('school_id', school.id).eq('status', 'active').order('surname'),
  ])
  const who = new Map((staff ?? []).map((s) => [s.id, [s.title ? `${s.title}.` : '', s.first_name, s.surname].filter(Boolean).join(' ')]))
  return (
    <>
      <h2>Classrooms</h2>
      <Notice error={error} />
      <div className="card">
        {canManage ? (
          <p>
            <Modal label="+ New classroom" title="New classroom">
              <form action={addClass}>
                <input type="hidden" name="slug" value={slug} />
                <label htmlFor="cn">Class</label>
                <input id="cn" name="name" type="text" placeholder="JSS 1" required />
                <label htmlFor="cl">Level</label>
                <select id="cl" name="level">
                  {school.levels.map((l) => <option key={l} value={l}>{cap(l)}</option>)}
                </select>
                <label htmlFor="ct">Class teacher</label>
                <select id="ct" name="class_teacher_id">
                  <option value="">—</option>
                  {(staff ?? []).map((s) => <option key={s.id} value={s.id}>{who.get(s.id)}</option>)}
                </select>
                <label htmlFor="ct2">2nd class teacher (optional)</label>
                <select id="ct2" name="second_teacher_id">
                  <option value="">—</option>
                  {(staff ?? []).map((s) => <option key={s.id} value={s.id}>{who.get(s.id)}</option>)}
                </select>
                <label htmlFor="cs">Stream (optional)</label>
                <input id="cs" name="stream" type="text" placeholder="Science" />
                <label htmlFor="co">Position in lists</label>
                <input id="co" name="sort_order" type="number" defaultValue={(classes?.length ?? 0) + 1} />
                <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
              </form>
            </Modal>
          </p>
        ) : null}
        <div className="row">
          <div>
            <label>Search</label>
            <TableSearch table="rooms" />
          </div>
        </div>
      </div>
      <div className="card">
        <div className="tw">
          <table id="rooms">
            <thead>
              <tr><th>Class</th><th>Level</th><th>Class teacher</th><th>2nd class teacher (optional)</th><th>Stream</th><th></th></tr>
            </thead>
            <tbody>
              {(classes ?? []).map((c) => (
                <tr key={c.id} data-r>
                  <td>{c.name}</td>
                  <td>{cap(c.level)}</td>
                  <td>{who.get(c.class_teacher_id) ?? '—'}</td>
                  <td>{who.get(c.second_teacher_id) ?? '—'}</td>
                  <td>{c.stream ?? '—'}</td>
                  <td>
                    <Link href={`/school/${slug}/rooms/${c.id}`}>{canManage ? 'Edit' : 'View'}</Link>
                    {canManage ? (
                      <>
                        {' · '}
                        <form action={deleteClass}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="id" value={c.id} />
                          <button className="lnk" aria-label={`Remove ${c.name}`}>✕</button>
                        </form>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!classes?.length ? <tr><td colSpan={6} className="hint">No classrooms yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
