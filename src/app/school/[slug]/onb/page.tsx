import { getSchool } from '@/lib/school'
import { SHEETS } from '@/lib/onboarding'
import { termName } from '@/lib/plans'
import { ImportForm } from './import-form'

export default async function Onboarding({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canManage, canFinance } = await getSchool(slug)
  if (!canManage && !canFinance) return (<><h2>Onboarding</h2><div className="card">You do not have access to this page.</div></>)
  const { data: terms } = await supabase.from('terms').select('id, session_year, term_no, is_current').eq('school_id', school.id).order('session_year', { ascending: false }).order('term_no', { ascending: false })
  const sheets = Object.entries(SHEETS)
    .filter(([key]) => (key === 'payments' ? canFinance : canManage))
    .map(([key, s]) => ({ key, title: s.title, help: s.help, needsTerm: !!s.needsTerm, columns: s.columns.map((c) => `${c.title}${c.required ? '*' : ''}`) }))
  return (
    <>
      <h2>Onboarding</h2>
      <div className="note">Bring your records in from Excel, including a term you ran on another system. Work down the list in order: classrooms, subjects, staff, students, then scores, attendance and fees already paid.</div>
      <div className="card">
        <b>Joining in the middle of a session?</b>
        <p className="hint" style={{ margin: '6px 0 0' }}>1. Add the earlier term under Academic Terms. 2. If that term was graded differently, add its marks under Grading System. 3. Bring in that term’s scores here and choose the term. Bloom Campus then builds the report cards, and the marks count towards the yearly result. 4. Add that term’s bills, then bring in the fees already paid, so nobody who has paid shows as owing.</p>
      </div>
      <ImportForm slug={slug} sheets={sheets} terms={(terms ?? []).map((t) => ({ id: t.id, name: termName(t), current: t.is_current }))} />
      <div className="card">
        <b>How it checks your sheet</b>
        <p className="hint" style={{ margin: '6px 0 0' }}>Every row is checked first. If anything is wrong, nothing is saved and you get a list of the rows to fix. Columns marked * must be filled. Headings can be in any order.</p>
      </div>
    </>
  )
}
