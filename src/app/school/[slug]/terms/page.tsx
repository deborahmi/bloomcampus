import { getSchool } from '@/lib/school'
import { btn, card, day, field, ghost, label } from '@/lib/ui'
import { addTerm, deleteTerm, setCurrentTerm } from '../actions'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }

export default async function Terms({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const { data: terms } = await supabase
    .from('terms')
    .select('id, session_year, term_no, starts_on, ends_on, next_term_begins, is_current')
    .eq('school_id', school.id)
    .order('session_year', { ascending: false })
    .order('term_no', { ascending: false })
  const thisYear = new Date().getFullYear()
  return (
    <>
      <h1 className="text-lg font-semibold">Terms</h1>
      <Notice error={error} />
      {!terms?.length ? <p className="opacity-70">No terms yet. Add the first one below.</p> : null}
      <ul className="flex flex-col gap-3">
        {(terms ?? []).map((t) => (
          <li key={t.id} className={`${card} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <div className="font-medium">
                Term {t.term_no}, {t.session_year}/{t.session_year + 1} {t.is_current ? <span className="ml-2 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">Current</span> : null}
              </div>
              <div className="text-sm opacity-70">
                {day(t.starts_on)} to {day(t.ends_on)}
                {t.next_term_begins ? ` · next term begins ${day(t.next_term_begins)}` : ''}
              </div>
            </div>
            {canManage ? (
              <div className="flex gap-2">
                {!t.is_current ? (
                  <form action={setCurrentTerm}>
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={t.id} />
                    <button className={ghost}>Make current</button>
                  </form>
                ) : null}
                <form action={deleteTerm}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={t.id} />
                  <button className={ghost}>Delete</button>
                </form>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {canManage ? (
        <form action={addTerm} className={`${card} grid gap-3 sm:grid-cols-3`}>
          <h2 className="font-semibold sm:col-span-3">Add a term</h2>
          <input type="hidden" name="slug" value={slug} />
          <label className={label}>
            Session starts in (year)
            <input name="session_year" type="number" min={2000} max={2100} defaultValue={thisYear} required className={field} />
          </label>
          <label className={label}>
            Term
            <select name="term_no" className={field}>
              <option value="1">First term</option>
              <option value="2">Second term</option>
              <option value="3">Third term</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm sm:mt-6">
            <input type="checkbox" name="is_current" /> This is the current term
          </label>
          <label className={label}>
            Starts on
            <input name="starts_on" type="date" required className={field} />
          </label>
          <label className={label}>
            Ends on
            <input name="ends_on" type="date" required className={field} />
          </label>
          <label className={label}>
            Next term begins (optional)
            <input name="next_term_begins" type="date" className={field} />
          </label>
          <div className="sm:col-span-3">
            <button className={btn}>Add term</button>
          </div>
        </form>
      ) : null}
    </>
  )
}
