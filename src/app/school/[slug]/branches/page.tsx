import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { cap, naira } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { createAdminClient } from '@/lib/supabase/admin'
import { Notice } from '../notice'
import { siteOrigin } from '@/lib/origin'
import { addBranch } from './actions'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function Branches({ params, searchParams }: Props) {
  const { slug } = await params
  const { error, ok } = await searchParams
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) return (<><h2>Branches</h2><div className="card">Only the school admin can see branches.</div></>)
  // Branches waiting for approval are locked, so the list is read by the server on the admin's behalf.
  let reader = supabase
  try { reader = createAdminClient() } catch { /* without the server key, only approved branches show */ }
  const { data: found } = school.group_id
    ? await reader.from('schools').select('id, name, slug, plan, branch_name, status').eq('group_id', school.group_id).order('created_at')
    : { data: [{ id: school.id, name: school.name, slug: school.slug, plan: school.plan, branch_name: school.branch_name, status: school.status }] }
  const branches = found ?? []
  const rows = await Promise.all(
    branches.map(async (b) => {
      const [students, staff, { data: term }] = await Promise.all([
        supabase.from('students').select('id', { count: 'exact', head: true }).eq('school_id', b.id).eq('status', 'active'),
        supabase.from('staff').select('id', { count: 'exact', head: true }).eq('school_id', b.id).eq('status', 'active'),
        supabase.from('terms').select('id').eq('school_id', b.id).eq('is_current', true).maybeSingle(),
      ])
      const { data: paid } = term ? await supabase.from('plan_payments').select('amount').eq('school_id', b.id).eq('term_id', term.id).eq('status', 'paid') : { data: [] }
      return { ...b, students: students.count ?? 0, staff: staff.count ?? 0, paid: (paid ?? []).reduce((sum, p) => sum + Number(p.amount), 0) }
    })
  )
  const host = (await siteOrigin()).replace(/^https?:\/\//, '')
  const total = (k: 'students' | 'staff' | 'paid') => rows.reduce((sum, r) => sum + r[k], 0)
  return (
    <>
      <h2>Branches</h2>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      <div className="note">Each branch runs on its own: its own teachers, students, classes, timetable, results, plan and bill. You sign in once and move between them.</div>
      <div className="stats">
        <div className="stat"><b>{rows.filter((r) => r.status === 'active').length}</b>Open {rows.filter((r) => r.status === 'active').length === 1 ? 'branch' : 'branches'}</div>
        <div className="stat"><b>{total('students')}</b>Active students</div>
        <div className="stat"><b>{total('staff')}</b>Staff</div>
        <div className="stat"><b>{naira(total('paid'))}</b>Paid to Bloom Campus this term</div>
      </div>
      <p>
        <Modal label="+ Add branch" title="Add a branch" wide>
          <form action={addBranch}>
            <input type="hidden" name="slug" value={slug} />
            {!school.group_id ? (
              <>
                <label htmlFor="b0">What do you call this branch (the one you are in now)?</label>
                <input id="b0" name="this_branch" type="text" placeholder="Ikeja" required />
              </>
            ) : null}
            <label htmlFor="b1">Name of the new branch</label>
            <input id="b1" name="branch_name" type="text" placeholder="Lekki" required />
            <label>Levels the new branch teaches</label>
            {['nursery', 'primary', 'secondary'].map((l) => (
              <label key={l} className="chk"><input type="checkbox" name="levels" value={l} defaultChecked={school.levels.includes(l)} /> {cap(l)}</label>
            ))}
            <label htmlFor="b2">Day or boarding</label>
            <select id="b2" name="boarding_mode" defaultValue={school.boarding_mode}>
              <option value="day">Day only</option>
              <option value="boarding">Boarding only</option>
              <option value="both">Day and boarding</option>
            </select>
            <label className="chk"><input type="checkbox" name="copy" defaultChecked /> Copy this branch’s classrooms and subjects to the new branch</label>
            <p className="hint">Bloom Campus approves each new branch before it opens. Teachers, students, fees, terms and results are not copied. The new branch starts on the {cap(school.plan)} plan and gets its own public page. You can change its plan at any time.</p>
            <p style={{ margin: '12px 0 0' }}><button className="btn">Add branch</button></p>
          </form>
        </Modal>
      </p>
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Branch</th><th>Status</th><th>Active students</th><th>Staff</th><th>Plan</th><th>Paid this term</th><th>Public page</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id}>
                  <td>{b.branch_name ?? b.name}{b.slug === slug ? <span className="hint"> (you are here)</span> : null}</td>
                  <td className={b.status === 'active' ? 'ok' : b.status === 'suspended' ? 'no' : ''}>{b.status === 'active' ? 'Open' : b.status === 'pending' ? 'Waiting for approval' : 'Suspended'}</td>
                  <td>{b.students}</td>
                  <td>{b.staff}</td>
                  <td>{cap(b.plan)}</td>
                  <td>{naira(b.paid)}</td>
                  <td>{b.status === 'active' ? <a href={`/s/${b.slug}`} target="_blank" rel="noopener">{host}/s/{b.slug}</a> : '—'}</td>
                  <td>{b.slug === slug || b.status !== 'active' ? null : <Link href={`/school/${b.slug}`}>Open</Link>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
