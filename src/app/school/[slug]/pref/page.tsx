import { getSchool } from '@/lib/school'
import { prefsOf } from '@/lib/admissions'
import { savePrefs } from '../branding'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function Preference({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin } = await getSchool(slug)
  const { data } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const prefs = prefsOf(data?.profile)
  return (
    <>
      <h2>Preference</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <form action={savePrefs} className="card">
        <input type="hidden" name="slug" value={slug} />
        <fieldset disabled={!canAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
          <label htmlFor="pf-d">Application deadline</label>
          <input id="pf-d" name="admDeadline" type="date" defaultValue={prefs.admDeadline} style={{ maxWidth: 220 }} />
          <label className="chk"><input type="checkbox" name="closeAfter" defaultChecked={prefs.closeAfter} /> Disable admission applications after the deadline</label>
          <p className="hint" style={{ margin: '0 0 10px 26px' }}>The day after the deadline, the student application form on your public page closes by itself. Leave the date empty for no deadline.</p>
          <label className="chk"><input type="checkbox" name="noAcceptAfter" defaultChecked={prefs.noAcceptAfter} /> Disable acceptance of admitted applicants after the deadline</label>
          <p className="hint" style={{ margin: '0 0 10px 26px' }}>When this is on, an application can no longer be accepted once the deadline has passed.</p>
          <label className="chk"><input type="checkbox" name="remindDefaulters" defaultChecked={prefs.remindDefaulters} /> Notify parents of fee defaulters</label>
          <p className="hint" style={{ margin: '0 0 10px 26px' }}>Puts a “Remind parents who owe” button on Fees Status. Pressing it sends each owing student’s portal a reminder with their balance. Nothing is sent by itself.</p>
          <label className="chk"><input type="checkbox" name="studentsSeeReports" defaultChecked={prefs.studentsSeeReports} /> Students can view their own report cards</label>
          <p className="hint" style={{ margin: '0 0 0 26px' }}>When this is off, students and parents cannot open report cards in the portal, even after results are published. Print them for collection instead.</p>
          {canAdmin ? <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p> : <p className="hint" style={{ margin: '12px 0 0' }}>Only the school admin can change preferences.</p>}
        </fieldset>
      </form>
    </>
  )
}
