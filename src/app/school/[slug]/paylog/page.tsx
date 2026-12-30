import { ExportLink } from '@/components/export-link'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { naira } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'
import { voidPayment } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; method?: string; status?: string; class?: string }> }
const METHOD: Record<string, string> = { cash: 'Cash', pos: 'POS', bank_transfer: 'Bank transfer', paystack: 'Paystack' }
const STATUS: Record<string, string> = { success: 'Success', pending_review: 'Waiting', rejected: 'Rejected', voided: 'Cancelled' }

export default async function PaymentLog({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canFinance, canManage } = await getSchool(slug)
  if (!canFinance && !canManage) return (<><h2>Payment Log</h2><div className="card">You do not have access to fees.</div></>)
  let query = supabase.from('payments').select('id, amount, method, status, reference, paid_at, recorded_by, student_id, receipts ( number )').eq('school_id', school.id).order('paid_at', { ascending: false }).limit(1000)
  if (q.method && METHOD[q.method]) query = query.eq('method', q.method)
  if (q.status && STATUS[q.status]) query = query.eq('status', q.status)
  const [{ data: payments }, { data: students }, { data: rooms }, { data: staff }] = await Promise.all([
    query,
    supabase.from('students').select('id, surname, first_name, classroom_id').eq('school_id', school.id),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('staff').select('user_id, surname, first_name').eq('school_id', school.id),
  ])
  const student = new Map((students ?? []).map((s) => [s.id, s]))
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  const by = new Map((staff ?? []).filter((s) => s.user_id).map((s) => [s.user_id, `${s.first_name} ${s.surname}`]))
  const rows = (payments ?? []).filter((p) => !q.class || student.get(p.student_id)?.classroom_id === q.class)
  const good = rows.filter((p) => p.status === 'success')
  const total = (m?: string) => good.filter((p) => !m || p.method === m).reduce((n, p) => n + Number(p.amount), 0)
  return (
    <>
      <h2>Payment Log</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <p><ExportLink slug={slug} what="paylog" /></p>
      <div className="note">Every payment in the order it happened. Confirmed payments have a receipt.</div>
      <div className="stats">
        <div className="stat">Money received (shown)<b>{naira(total())}</b></div>
        <div className="stat">Payments<b>{rows.length}</b></div>
        <div className="stat">Waiting<b>{rows.filter((p) => p.status === 'pending_review').length}</b></div>
      </div>
      <div className="card">
        <div className="row">
          <div><label>Search</label><TableSearch table="paylog" /></div>
          <FilterSelect name="method" label="Method" options={[['', 'All'], ...Object.entries(METHOD)]} />
          <FilterSelect name="status" label="Status" options={[['', 'All'], ...Object.entries(STATUS)]} />
          <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>{Object.entries(METHOD).filter(([m]) => total(m) > 0).map(([m, name]) => `${name}: ${naira(total(m))}`).join(' · ') || 'No confirmed payments shown.'}</p>
      </div>
      <div className="card">
        <div className="tw">
          <table id="paylog">
            <thead>
              <tr><th>Time</th><th>Reference</th><th>Student</th><th>Class</th><th>Method</th><th>Amount</th><th>Status</th><th>Receipt</th><th>By</th><th></th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const s = student.get(p.student_id)
                const receipt = p.receipts as unknown as { number: string }[] | { number: string } | null
                const number = Array.isArray(receipt) ? receipt[0]?.number : receipt?.number
                return (
                  <tr key={p.id} data-r>
                    <td>{p.paid_at.slice(0, 16).replace('T', ' ')}</td>
                    <td>{p.reference ?? '—'}</td>
                    <td>{s ? `${s.first_name} ${s.surname}` : '—'}</td>
                    <td>{s ? room.get(s.classroom_id) ?? '—' : '—'}</td>
                    <td>{METHOD[p.method] ?? p.method}</td>
                    <td>{naira(p.amount)}</td>
                    <td className={p.status === 'success' ? 'ok' : p.status === 'voided' || p.status === 'rejected' ? 'no' : ''}>{STATUS[p.status] ?? p.status}</td>
                    <td>{number ? <Link href={`/school/${slug}/receipt/${p.id}`}>{number}</Link> : '—'}</td>
                    <td>{by.get(p.recorded_by) ?? '—'}</td>
                    <td>
                      {canFinance && p.status === 'success' ? (
                        <Modal label="Cancel" title="Cancel this payment" className="lnk">
                          <form action={voidPayment}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={p.id} />
                            <p>{naira(p.amount)} from {s ? `${s.first_name} ${s.surname}` : 'this student'} will stop counting towards their fees. The record and receipt are kept, marked as cancelled.</p>
                            <label>Why is it being cancelled?</label>
                            <input name="reason" type="text" aria-label="Reason" required />
                            <p style={{ margin: '12px 0 0' }}><button className="btn">Cancel payment</button></p>
                          </form>
                        </Modal>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!rows.length ? <tr><td colSpan={10} className="hint">No payments yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
