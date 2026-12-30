import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { deleteDailyReport, saveDailyReport } from '../daily'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string }> }

export default async function DailyReport({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage, roles, isOwner, userId } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Daily Report</h2><div className="card">You do not have access to this page.</div></>)
  let query = supabase.from('daily_reports').select('id, classroom_id, report_date, body, created_by').eq('school_id', school.id).order('report_date', { ascending: false }).limit(300)
  if (q.class) query = query.eq('classroom_id', q.class)
  const [{ data: reports }, { data: rooms }] = await Promise.all([query, supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name')])
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  return (
    <>
      <h2>Daily Report</h2>
      <Notice error={q.error} />
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <div><label>Search</label><TableSearch table="daily" /></div>
        </div>
        <p style={{ margin: '12px 0 0' }}>
          <Modal label="+ New daily report" title="Add new">
            <form action={saveDailyReport}>
              <input type="hidden" name="slug" value={slug} />
              <label>Date</label>
              <input name="report_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} aria-label="Date" required />
              <label>Class</label>
              <select name="classroom_id" defaultValue={q.class ?? ''} aria-label="Class" required>{(rooms ?? []).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
              <label>Report</label>
              <textarea name="body" rows={4} aria-label="Report" required />
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
            </form>
          </Modal>
        </p>
      </div>
      <div className="card">
        <div className="tw">
          <table id="daily">
            <thead><tr><th>Date</th><th>Class</th><th>Report</th><th></th></tr></thead>
            <tbody>
              {(reports ?? []).map((r) => (
                <tr key={r.id} data-r>
                  <td>{r.report_date}</td>
                  <td>{room.get(r.classroom_id) ?? '—'}</td>
                  <td style={{ whiteSpace: 'pre-wrap', maxWidth: 520 }}>{r.body}</td>
                  <td>
                    {canManage || r.created_by === userId ? (
                      <form action={deleteDailyReport}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="id" value={r.id} />
                        <button className="lnk" aria-label="Remove report">✕</button>
                      </form>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!reports?.length ? <tr><td colSpan={4} className="hint">No daily reports yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
