import { prefsOf } from '@/lib/admissions'
import { remindDefaulters } from '../money'
import { ExportLink } from '@/components/export-link'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { termFees, termsAndRooms } from '@/lib/fees-data'
import { ledger } from '@/lib/fees'
import { naira, termName } from '@/lib/plans'
import { FilterSelect } from '@/components/filter-select'
import { decideTransfer } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ term?: string; class?: string; show?: string; error?: string; ok?: string }> }

export default async function FeesStatus({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canFinance, canManage } = await getSchool(slug)
  if (!canFinance && !canManage) return (<><h2>Fees Status</h2><div className="card">You do not have access to fees.</div></>)
  const { terms, rooms } = await termsAndRooms(supabase, school.id)
  const term = terms.find((x) => x.id === q.term) ?? terms.find((x) => x.is_current) ?? terms[0]
  if (!term) return (<><h2>Fees Status</h2><div className="card">Add a term first, under Academics, then Academic Terms.</div></>)
  const { students, bills, paid } = await termFees(supabase, school.id, term.id, q.class || undefined)
  const { data: waiting } = await supabase.from('payments').select('id, amount, method, reference, note, paid_at, student_id, account_id').eq('school_id', school.id).eq('status', 'pending_review').order('paid_at')
  const { data: banks } = await supabase.from('school_bank_accounts').select('id, label, account_number').eq('school_id', school.id)
  const bankOf = new Map((banks ?? []).map((b) => [b.id, `${b.label} (${b.account_number})`]))
  const { data: names } = waiting?.length ? await supabase.from('students').select('id, first_name, surname').in('id', waiting.map((w) => w.student_id)) : { data: [] }
  const who = new Map((names ?? []).map((n) => [n.id, `${n.first_name} ${n.surname}`]))
  const transfers = (waiting ?? []).filter((w) => w.method === 'bank_transfer')
  const { data: prof } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const remind = prefsOf(prof?.profile).remindDefaulters
  const rows = students.map((s) => ({ s, book: ledger(s, bills, paid) }))
  const owing = rows.filter((r) => r.book.balance > 0)
  const clear = rows.filter((r) => r.book.balance <= 0)
  const sum = (k: 'balance' | 'paid' | 'due') => rows.reduce((n, r) => n + r.book[k], 0)
  const showPaid = q.show === 'paid'
  const list = showPaid ? clear : owing
  const room = new Map(rooms.map((r) => [r.id, r.name]))
  const link = (show: string) => `/school/${slug}/feestat?${new URLSearchParams({ ...(q.term ? { term: q.term } : {}), ...(q.class ? { class: q.class } : {}), show })}`
  return (
    <>
      <h2>Fees Status</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <p><ExportLink slug={slug} what="feestat" query={{ term: term.id, class: q.class }} /></p>
      {canFinance && remind && owing.length ? (
        <form action={remindDefaulters} style={{ margin: '0 0 10px' }}>
          <input type="hidden" name="slug" value={slug} /><input type="hidden" name="term_id" value={term.id} /><input type="hidden" name="class" value={q.class ?? ''} />
          <button className="btn g">🔔 Remind parents who owe ({owing.length})</button>
        </form>
      ) : null}
      <div className="note">Fully paid students and defaulters. A defaulter is anyone with an unpaid compulsory fee. Optional bills do not count.</div>
      <div className="stats">
        <div className="stat">Fully paid<b>{clear.length}</b></div>
        <div className="stat">Defaulters<b>{owing.length}</b></div>
        <div className="stat">Compulsory outstanding<b>{naira(sum('balance'))}</b></div>
        <div className="stat">Already received<b>{naira(sum('paid'))}</b><span className="hint">of {naira(sum('due'))} billed this term, all bills</span></div>
      </div>
      <div className="card">
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...rooms.map((r) => [r.id, r.name] as [string, string])]} />
          <FilterSelect name="term" label="Term" options={terms.map((x) => [x.id, termName(x)] as [string, string])} />
        </div>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={link('owing')} className={showPaid ? 'btn g' : 'btn'}>Defaulters ({owing.length})</Link>
          <Link href={link('paid')} className={showPaid ? 'btn' : 'btn g'}>Fully paid ({clear.length})</Link>
        </p>
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Student</th><th>Class</th><th>Progress</th><th>Balance</th><th></th></tr>
            </thead>
            <tbody>
              {list.map(({ s, book }) => (
                <tr key={s.id}>
                  <td>{s.first_name} {s.surname}</td>
                  <td>{room.get(s.classroom_id) ?? '—'}</td>
                  <td>{book.pct}% of compulsory fees</td>
                  <td>{naira(book.balance)}</td>
                  <td>{canFinance ? <Link href={`/school/${slug}/inv?term=${term.id}&student=${s.id}`}>{book.left > 0 ? 'Record payment' : 'View'}</Link> : null}</td>
                </tr>
              ))}
              {!list.length ? <tr><td colSpan={5} className="hint">{showPaid ? 'No one has fully paid yet.' : 'No defaulters. 🎉'}</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
      <div className="card">
        <b>Bank transfers to validate</b> <span className="hint">({transfers.length} pending)</span>
        {transfers.length ? (
          <div className="tw">
            <table>
              <thead><tr><th>Date</th><th>Student</th><th>Amount</th><th>Paid into</th><th>Teller No. / Ref.</th><th>Details</th><th></th></tr></thead>
              <tbody>
                {transfers.map((w) => (
                  <tr key={w.id}>
                    <td>{w.paid_at.slice(0, 10)}</td>
                    <td>{who.get(w.student_id) ?? '—'}</td>
                    <td>{naira(w.amount)}</td>
                    <td>{bankOf.get(w.account_id ?? '') ?? '—'}</td>
                    <td>{w.reference ?? '—'}</td>
                    <td>{w.note ?? '—'}</td>
                    <td>
                      {canFinance ? (
                        <>
                          <form action={decideTransfer} style={{ display: 'inline' }}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={w.id} />
                            <input type="hidden" name="decision" value="confirm" />
                            <button className="lnk">Confirm</button>
                          </form>
                          {' · '}
                          <form action={decideTransfer} style={{ display: 'inline' }}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={w.id} />
                            <input type="hidden" name="decision" value="reject" />
                            <button className="lnk">Reject</button>
                          </form>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="hint" style={{ margin: '6px 0 0' }}>No transfers waiting. Check your bank statement before confirming one.</p>}
      </div>
    </>
  )
}
