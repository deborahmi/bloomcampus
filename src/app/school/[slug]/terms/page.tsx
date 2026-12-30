import { getSchool } from '@/lib/school'
import { Modal } from '@/components/modal'
import { addTerm, deleteTerm, setCurrentTerm, updateTerm } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }
const NAMES = ['First', 'Second', 'Third']

export default async function Terms({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const { data: terms } = await supabase
    .from('terms')
    .select('id, session_year, term_no, starts_on, ends_on, next_term_begins, is_current')
    .eq('school_id', school.id)
    .order('session_year')
    .order('term_no')
  const name = (t: { term_no: number; session_year: number }) => `${NAMES[t.term_no - 1]} Term ${t.session_year}/${String(t.session_year + 1).slice(2)}`
  return (
    <>
      <h2>Academic Terms</h2>
      <Notice error={error} />
      {canManage ? (
        <p>
          <Modal label="+ New term" title="New term">
            <form action={addTerm}>
              <input type="hidden" name="slug" value={slug} />
              <label htmlFor="ty">Session starts in (year)</label>
              <input id="ty" name="session_year" type="number" min={2000} max={2100} defaultValue={2026} required />
              <label htmlFor="tn">Term</label>
              <select id="tn" name="term_no">
                {NAMES.map((n, i) => <option key={n} value={i + 1}>{n} Term</option>)}
              </select>
              <label htmlFor="ts">Start</label>
              <input id="ts" name="starts_on" type="date" required />
              <label htmlFor="te">End</label>
              <input id="te" name="ends_on" type="date" required />
              <label htmlFor="tx">Next term begins (optional)</label>
              <input id="tx" name="next_term_begins" type="date" />
              <label className="chk"><input type="checkbox" name="is_current" /> This is the current term</label>
              <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
            </form>
          </Modal>
        </p>
      ) : null}
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Term</th><th>Start</th><th>End</th><th>Current</th><th></th></tr>
            </thead>
            <tbody>
              {(terms ?? []).map((t) => (
                <tr key={t.id}>
                  <td>{name(t)}</td>
                  <td>{t.starts_on}</td>
                  <td>{t.ends_on}</td>
                  <td>{t.is_current ? 'Yes' : 'No'}</td>
                  <td>
                    {canManage ? (
                      <>
                        {!t.is_current ? (
                          <>
                            <form action={setCurrentTerm}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="id" value={t.id} />
                              <button className="lnk">Make current</button>
                            </form>{' · '}
                          </>
                        ) : null}
                        <Modal label="Edit" title={`Edit ${name(t)}`} className="lnk">
                          <form action={updateTerm}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={t.id} />
                            <label>Start</label>
                            <input name="starts_on" type="date" defaultValue={t.starts_on} aria-label="Start" required />
                            <label>End</label>
                            <input name="ends_on" type="date" defaultValue={t.ends_on} aria-label="End" required />
                            <label>Next term begins (optional)</label>
                            <input name="next_term_begins" type="date" defaultValue={t.next_term_begins ?? ''} aria-label="Next term begins" />
                            <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
                          </form>
                        </Modal>{' · '}
                        <form action={deleteTerm}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="id" value={t.id} />
                          <button className="lnk" aria-label={`Remove ${name(t)}`}>✕</button>
                        </form>
                      </>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!terms?.length ? <tr><td colSpan={5} className="hint">No terms yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
