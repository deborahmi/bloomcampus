import { ExportLink } from '@/components/export-link'
import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { TableSearch } from '@/components/table-search'
import { FilterSelect } from '@/components/filter-select'
import { addParent, deleteParent } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string }> }

export default async function Parents({ params, searchParams }: Props) {
  const { slug } = await params
  const { error, class: classId } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: parents }, { data: students }, { data: rooms }] = await Promise.all([
    supabase.from('parents').select('id, name, phone').eq('school_id', school.id).order('name'),
    supabase.from('students').select('parent_id, surname, first_name, classroom_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
  ])
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  const rows = (parents ?? [])
    .map((p) => ({ ...p, kids: (students ?? []).filter((s) => s.parent_id === p.id) }))
    .filter((p) => !classId || p.kids.some((k) => k.classroom_id === classId))
  return (
    <>
      <h2>Parents</h2>
      <Notice error={error} />
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <div>
            <label>Search</label>
            <TableSearch table="parents" />
          </div>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>{classId ? `Parents in ${room.get(classId) ?? 'this class'}` : 'All parents'}: <b>{rows.length}</b></p>
      </div>
      <p><ExportLink slug={slug} what="parents" /></p>
      {canManage ? (
        <p>
          <Modal label="+ New parent" title="Add Parent">
            <form action={addParent}>
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="pn">Name</label>
              <input id="pn" name="name" type="text" required />
              <label htmlFor="pp">Phone</label>
              <input id="pp" name="phone" type="tel" />
              <label htmlFor="pe">Email (optional)</label>
              <input id="pe" name="email" type="email" />
              <p className="hint">Link children to this parent on each student’s Edit page.</p>
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
            </form>
          </Modal>
        </p>
      ) : null}
      <div className="card">
        <div className="tw">
          <table id="parents">
            <thead>
              <tr><th>Name</th><th>Phone</th><th>Children (class)</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} data-r>
                  <td>{p.name}</td>
                  <td>{p.phone ?? '—'}</td>
                  <td>{p.kids.map((k) => `${k.first_name} ${k.surname} (${room.get(k.classroom_id) ?? '—'})`).join('; ') || '—'}</td>
                  <td>
                    {canManage ? (
                      <form action={deleteParent}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="id" value={p.id} />
                        <button className="lnk" aria-label={`Remove ${p.name}`}>✕</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={4} className="hint">No parents yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
