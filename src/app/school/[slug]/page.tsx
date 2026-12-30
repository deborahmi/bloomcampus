import { getSchool } from '@/lib/school'
import { card, day } from '@/lib/ui'

export default async function Overview({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canManage } = await getSchool(slug)
  const count = async (table: string) =>
    (await supabase.from(table).select('id', { count: 'exact', head: true }).eq('school_id', school.id)).count ?? 0
  const [students, staff, classes, subjects, { data: term }] = await Promise.all([
    count('students'), count('staff'), count('classrooms'), count('subjects'),
    supabase.from('terms').select('session_year, term_no, starts_on, ends_on').eq('school_id', school.id).eq('is_current', true).maybeSingle(),
  ])
  const tiles = canManage ? [['Students', students], ['Staff', staff], ['Classes', classes], ['Subjects', subjects]] : []
  return (
    <>
      <section className={card}>
        <h1 className="text-lg font-semibold">Current term</h1>
        {term ? (
          <p className="mt-1">
            Term {term.term_no}, {term.session_year}/{term.session_year + 1} session · {day(term.starts_on)} to {day(term.ends_on)}
          </p>
        ) : (
          <p className="mt-1 opacity-70">No current term has been set yet.</p>
        )}
      </section>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tiles.map(([name, n]) => (
          <div key={name} className={card}>
            <div className="text-2xl font-semibold">{n}</div>
            <div className="text-sm opacity-70">{name}</div>
          </div>
        ))}
      </section>
    </>
  )
}
