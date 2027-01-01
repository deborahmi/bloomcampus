import { getSchool } from '@/lib/school'
import { naira } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { decideDamage, reportDamage, withdrawDamage } from './damage'
import { Notice } from './notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }
const STATUS: Record<string, string> = { pending: 'Pending', billed: 'Student billed', dismissed: 'Dismissed' }

// One screen for both sides: staff report damage and watch the decision ("tdmg" and "hdmg");
// the accountant/bursar and management review every report ("dmgr").
export function damageScreen(page: 'tdmg' | 'hdmg' | 'dmgr') {
  return async function DamageReports({ params, searchParams }: Props) {
    const { slug } = await params
    const q = await searchParams
    const { supabase, school, canFinance, canManage, roles, isOwner, userId } = await getSchool(slug)
    const review = page === 'dmgr'
    if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Damage reports</h2><div className="card">This page is for staff.</div></>)
    if (review && !canFinance && !canManage) return (<><h2>Damage reports</h2><div className="card">Only the accountant/bursar and the school’s management review damage reports.</div></>)
    let query = supabase.from('damage_reports').select('id, student_id, item, details, cost, status, decision_note, reported_by, created_at').eq('school_id', school.id).order('created_at', { ascending: false }).limit(500)
    if (!review) query = query.eq('reported_by', userId)
    const [{ data: reports }, { data: students }, { data: rooms }, { data: staff }] = await Promise.all([
      query,
      supabase.from('students').select('id, first_name, surname, classroom_id').eq('school_id', school.id).eq('status', 'active').order('surname').order('first_name').limit(5000),
      supabase.from('classrooms').select('id, name').eq('school_id', school.id),
      supabase.from('staff').select('user_id, title, first_name, surname').eq('school_id', school.id),
    ])
    const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
    const pupil = new Map((students ?? []).map((s) => [s.id, `${s.first_name} ${s.surname} (${room.get(s.classroom_id) ?? '—'})`]))
    const reporter = new Map((staff ?? []).filter((s) => s.user_id).map((s) => [s.user_id as string, `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`]))
    return (
      <>
        <h2>Damage reports</h2>
        <Notice error={q.error} />
        {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
        <div className="note">{review ? 'Staff report damaged property here. Review each report, then bill the student or dismiss it. A billed amount is added to that student’s invoice.' : 'Report damaged property. The accountant/bursar reviews it and may bill the student. You will see the decision here.'}</div>
        <div className="card">
          <Modal label="+ New damage report" title="New damage report">
            <form action={reportDamage}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="page" value={page} />
              <label htmlFor="dm-s">Student</label>
              <select id="dm-s" name="student_id" required defaultValue="">
                <option value="" disabled>Choose…</option>
                {(students ?? []).map((s) => <option key={s.id} value={s.id}>{pupil.get(s.id)}</option>)}
              </select>
              <label htmlFor="dm-i">What was damaged</label>
              <input id="dm-i" name="item" type="text" maxLength={120} placeholder="Classroom window, lab microscope…" required />
              <label htmlFor="dm-d">What happened (optional)</label>
              <textarea id="dm-d" name="details" rows={3} maxLength={600} />
              <label htmlFor="dm-c">Cost to repair or replace, if you know it (₦)</label>
              <input id="dm-c" name="cost" type="number" min={0} step="0.01" />
              <p style={{ margin: '12px 0 0' }}><button className="btn">Send report</button></p>
            </form>
          </Modal>
        </div>
        <div className="card">
          <div className="tw">
            <table>
              <thead><tr><th>Date</th><th>Student</th><th>Damaged</th>{review ? <th>Reported by</th> : null}<th>Cost</th><th>Decision</th><th></th></tr></thead>
              <tbody>
                {(reports ?? []).map((r) => (
                  <tr key={r.id}>
                    <td>{r.created_at.slice(0, 10)}</td>
                    <td>{pupil.get(r.student_id) ?? 'A former student'}</td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 300 }}>{r.item}{r.details ? <><br /><span className="hint">{r.details}</span></> : null}</td>
                    {review ? <td>{reporter.get(r.reported_by) ?? 'School admin'}</td> : null}
                    <td>{r.cost !== null ? naira(r.cost) : '—'}</td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 240 }}>{r.status === 'billed' ? <span className="ok">{STATUS.billed}</span> : r.status === 'dismissed' ? <span className="no">{STATUS.dismissed}</span> : STATUS.pending}{r.decision_note ? <><br /><span className="hint">{r.decision_note}</span></> : null}</td>
                    <td>
                      {r.status === 'pending' && review ? (
                        <Modal label="Decide" title={`Damage: ${r.item}`} className="lnk">
                          <form action={decideDamage}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={r.id} />
                            <p style={{ margin: 0 }}><b>{pupil.get(r.student_id) ?? 'A former student'}</b>{r.details ? <><br /><span className="hint">{r.details}</span></> : null}</p>
                            <label htmlFor={`dc-a-${r.id}`}>Amount to bill the student (₦)</label>
                            <input id={`dc-a-${r.id}`} name="amount" type="number" min={0} step="0.01" defaultValue={r.cost ?? ''} disabled={!canFinance} />
                            <label className="chk"><input type="checkbox" name="compulsory" defaultChecked disabled={!canFinance} /> Compulsory (counts towards the school’s fee rules)</label>
                            <label htmlFor={`dc-n-${r.id}`}>Note for the person who reported it (optional)</label>
                            <input id={`dc-n-${r.id}`} name="note" type="text" maxLength={300} />
                            <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                              {canFinance ? <button className="btn" name="decision" value="bill">Bill the student</button> : null}
                              <button className="btn g" name="decision" value="dismiss">Dismiss the report</button>
                            </p>
                            {canFinance ? null : <p className="hint" style={{ margin: '8px 0 0' }}>Only the school admin or accountant/bursar can bill a student. You can dismiss the report.</p>}
                          </form>
                        </Modal>
                      ) : r.status === 'pending' && r.reported_by === userId ? (
                        <form action={withdrawDamage}>
                          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="page" value={page} /><input type="hidden" name="id" value={r.id} />
                          <button className="lnk">Withdraw</button>
                        </form>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {!reports?.length ? <tr><td colSpan={7} className="hint">No reports yet.</td></tr> : null}
              </tbody>
            </table>
          </div>
        </div>
      </>
    )
  }
}
