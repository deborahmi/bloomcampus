import Link from 'next/link'
import { requireOwner } from '@/lib/auth'
import { Modal } from '@/components/modal'
import { siteOrigin } from '@/lib/origin'
import { decideSchool, updateSchool } from '../actions'
import { NewSchoolForm } from '../new-school'

export default async function Schools() {
  const supabase = await requireOwner()
  const host = (await siteOrigin()).replace(/^https?:\/\//, '')
  const { data: schools, error } = await supabase.from('schools').select('id, name, slug, plan, status, created_at, group_id, branch_name, verified_at').order('created_at', { ascending: false })
  return (
    <>
      <h2>Schools</h2>
      <p>
        <Modal label="+ New school" title="New school" wide>
          <NewSchoolForm />
        </Modal>
      </p>
      {error ? <p role="alert" className="no">We could not load the schools. Please try again.</p> : null}
      {(schools ?? []).some((s) => s.status === 'pending') ? (
        <div className="card">
          <b>Waiting for your approval</b>
          <div className="tw">
            <table>
              <thead>
                <tr><th>School</th><th>Kind</th><th>Asked on</th><th>Plan</th><th></th></tr>
              </thead>
              <tbody>
                {(schools ?? []).filter((s) => s.status === 'pending').map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}{s.group_id || s.verified_at ? (s.group_id ? null : <div className="ok" style={{ fontSize: 12 }}>Email verified ✓</div>) : <div className="no" style={{ fontSize: 12 }}>Email not verified yet</div>}</td>
                    <td>{s.group_id ? 'New branch' : 'New school'}</td>
                    <td>{new Date(s.created_at).toLocaleDateString('en-GB')}</td>
                    <td style={{ textTransform: 'capitalize' }}>{s.plan}</td>
                    <td>
                      <form action={decideSchool}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="decision" value="approve" />
                        <button className="lnk">Approve</button>
                      </form>
                      {' · '}
                      <form action={decideSchool}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="decision" value="reject" />
                        <button className="lnk">Turn down</button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>School</th><th>Public portfolio</th><th>Added</th><th>Plan</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {(schools ?? []).map((s) => (
                <tr key={s.id}>
                  <td><Link href={`/school/${s.slug}`}>{s.name}</Link></td>
                  <td>{s.status === 'active' ? <a href={`/s/${s.slug}`} target="_blank" rel="noopener">{host}/s/{s.slug}</a> : <span className="hint">Opens when the school is active</span>}</td>
                  <td>{new Date(s.created_at).toLocaleDateString('en-GB')}</td>
                  <td colSpan={3}>
                    <form action={updateSchool} style={{ display: 'flex', gap: 6 }}>
                      <input type="hidden" name="id" value={s.id} />
                      <select name="plan" defaultValue={s.plan} aria-label={`Plan for ${s.name}`} style={{ width: 120 }}>
                        <option value="basic">Basic</option>
                        <option value="standard">Standard</option>
                        <option value="premium">Premium</option>
                      </select>
                      <select name="status" defaultValue={s.status} aria-label={`Status of ${s.name}`} style={{ width: 130 }}>
                        <option value="active">Active</option>
                        <option value="suspended">Suspended</option>
                        <option value="pending">Pending</option>
                      </select>
                      <button className="btn g">Save</button>
                    </form>
                  </td>
                </tr>
              ))}
              {!schools?.length ? <tr><td colSpan={6} className="hint">No schools yet. Add the first one with “+ New school”.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
