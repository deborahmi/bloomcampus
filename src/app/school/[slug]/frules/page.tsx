import { getSchool } from '@/lib/school'
import { RULES, rulesOf } from '@/lib/fees'
import { saveRules } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function FeeRules({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin, canFinance } = await getSchool(slug)
  if (!canFinance) return (<><h2>Fee Rules</h2><div className="card">You do not have access to fee rules.</div></>)
  const { data } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const rules = rulesOf(data?.profile)
  const at = (pct: number) => RULES.filter(([k]) => (k !== 'exeat' || school.boarding_mode !== 'day') && rules[k] <= pct && rules[k] > 0).map(([, name]) => name).join(', ') || 'Nothing extra'
  return (
    <>
      <h2>Fee Rules</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Decide how much of the compulsory fees a student must have paid to use each service. Optional bills and damage charges do not count.</div>
      <form action={saveRules} className="card">
        <input type="hidden" name="slug" value={slug} />
        <fieldset disabled={!canAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
          <div className="tw">
            <table>
              <thead>
                <tr><th>Service</th><th>Minimum paid</th></tr>
              </thead>
              <tbody>
                {RULES.filter(([key]) => key !== 'exeat' || school.boarding_mode !== 'day').map(([key, name]) => (
                  <tr key={key}>
                    <td>{name}</td>
                    <td>
                      <select name={key} defaultValue={rules[key]} aria-label={`Minimum for ${name}`} style={{ width: 160 }}>
                        <option value={0}>Always open</option>
                        {[25, 50, 75, 100].map((p) => <option key={p} value={p}>{p}%</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canAdmin ? <p style={{ margin: '12px 0 0' }}><button className="btn">Save rules</button></p> : <p className="hint" style={{ margin: '12px 0 0' }}>Only the school admin can change these.</p>}
        </fieldset>
      </form>
      <div className="card">
        {[25, 50, 75, 100].map((p) => (
          <p key={p} style={{ margin: '0 0 8px' }}><b>At {p}% paid{p === 100 ? ' (full access)' : ''}</b><br /><span className="hint">{at(p)}</span></p>
        ))}
      </div>
    </>
  )
}
