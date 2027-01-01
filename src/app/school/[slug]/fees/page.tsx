import { ExportLink } from '@/components/export-link'
import { getSchool } from '@/lib/school'
import { termFees, termsAndRooms } from '@/lib/fees-data'
import { ledger, RULES, rulesOf } from '@/lib/fees'
import { cap, naira, termName } from '@/lib/plans'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ term?: string; class?: string }> }
const SHORT: Record<string, string> = { results: 'Results', exam: 'Exam hall', cbt: 'CBT tests', notes: 'Lesson notes', homework: 'Homework', exeat: 'Exeat' }

export default async function FeesClearance({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, roles, isOwner } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Fees Clearance</h2><div className="card">You do not have access to this page.</div></>)
  const { terms, rooms } = await termsAndRooms(supabase, school.id)
  const term = terms.find((x) => x.id === q.term) ?? terms.find((x) => x.is_current) ?? terms[0]
  if (!term) return (<><h2>Fees Clearance</h2><div className="card">Add a term first, under Academics, then Academic Terms.</div></>)
  const [{ students, bills, paid }, { data: prof }] = await Promise.all([termFees(supabase, school.id, term.id, q.class || undefined), supabase.from('schools').select('profile').eq('id', school.id).single()])
  const rules = rulesOf(prof?.profile)
  const boarding = school.boarding_mode === 'both'
  const keys = RULES.map(([k]) => k).filter((k) => k !== 'exeat' || school.boarding_mode !== 'day')
  const rows = students.map((s) => ({ s, book: ledger(s, bills, paid) }))
  const room = new Map(rooms.map((r) => [r.id, r.name]))
  const n = (fn: (pct: number) => boolean) => rows.filter((r) => fn(r.book.pct)).length
  return (
    <>
      <h2>Fees Clearance</h2>
      <p><ExportLink slug={slug} what="fees" query={{ term: term.id, class: q.class }} /></p>
      <div className="note">Nothing to fill in here. Every student’s clearance is worked out from what has been paid and your Fee Rules, and it updates the moment a payment is confirmed.</div>
      <div className="stats">
        <div className="stat">Fully cleared<b>{n((p) => p >= 100)}</b></div>
        <div className="stat">Cleared for the exam hall<b>{n((p) => p >= rules.exam)}</b></div>
        <div className="stat">Not fully cleared<b>{n((p) => p < 100)}</b></div>
      </div>
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...rooms.map((r) => [r.id, r.name] as [string, string])]} />
          <FilterSelect name="term" label="Term" options={terms.map((x) => [x.id, termName(x)] as [string, string])} />
          <div><label>Search</label><TableSearch table="clearance" /></div>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>{keys.map((k) => `${SHORT[k]}: ${rules[k] ? `${rules[k]}% paid` : 'always open'}`).join(' · ')}. Change these under Fee Rules.</p>
      </div>
      <div className="card">
        <div className="tw">
          <table id="clearance">
            <thead>
              <tr><th>Student</th><th>Class</th>{boarding ? <th>Day / boarding</th> : null}<th>Paid</th><th>Balance</th>{keys.map((k) => <th key={k}>{SHORT[k]}</th>)}<th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map(({ s, book }) => (
                <tr key={s.id} data-r>
                  <td>{s.first_name} {s.surname}</td>
                  <td>{room.get(s.classroom_id) ?? '—'}</td>
                  {boarding ? <td>{cap(s.residence)}</td> : null}
                  <td>{book.pct}%</td>
                  <td>{naira(book.balance)}</td>
                  {keys.map((k) => (
                    <td key={k}>{k === 'exeat' && s.residence !== 'boarding' ? '—' : book.pct >= rules[k] ? <span className="ok">✓ Open</span> : <span className="no">🔒 Locked</span>}</td>
                  ))}
                  <td>{book.pct >= 100 ? <span className="ok">Cleared</span> : 'Owing'}</td>
                </tr>
              ))}
              {!rows.length ? <tr><td colSpan={keys.length + (boarding ? 6 : 5)} className="hint">No active students.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
