import { getSchool } from '@/lib/school'
import { termsAndRooms } from '@/lib/fees-data'
import { naira, termName } from '@/lib/plans'
import type { Bill } from '@/lib/fees'
import { Modal } from '@/components/modal'
import { FilterSelect } from '@/components/filter-select'
import { copyBills, deleteBill, saveBill } from '../money'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; term?: string }> }
const FOR: Record<string, string> = { all: '', day: ' · day students only', boarding: ' · boarders only' }

function BillForm({ slug, termId, rooms, boarding, bill }: { slug: string; termId: string; rooms: { id: string; name: string }[]; boarding: boolean; bill?: Bill }) {
  return (
    <form action={saveBill}>
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="term_id" value={termId} />
      {bill ? <input type="hidden" name="id" value={bill.id} /> : null}
      <label>Bill</label>
      <input name="name" type="text" placeholder="Tuition" defaultValue={bill?.name ?? ''} aria-label="Bill name" required />
      <div className="row">
        <div>
          <label>Type</label>
          <select name="compulsory" defaultValue={bill && !bill.compulsory ? 'no' : 'yes'} aria-label="Type">
            <option value="yes">Compulsory</option>
            <option value="no">Optional</option>
          </select>
        </div>
        <div>
          <label>For</label>
          <select name="classroom_id" defaultValue={bill?.classroom_id ?? ''} aria-label="For class">
            <option value="">All classes</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      </div>
      {boarding ? (
        <>
          <label>Applies to</label>
          <select name="applies_to" defaultValue={bill?.applies_to ?? 'all'} aria-label="Applies to">
            <option value="all">Day students and boarders</option>
            <option value="day">Day students only</option>
            <option value="boarding">Boarders only</option>
          </select>
        </>
      ) : null}
      <div className="row">
        <div><label>{boarding ? 'Amount for day students (₦)' : 'Amount (₦)'}</label><input name="amount" type="number" min={0} step="0.01" defaultValue={bill ? Number(bill.amount) : ''} aria-label="Amount" required /></div>
        {boarding ? <div><label>Amount for boarders (₦), if different</label><input name="amount_boarding" type="number" min={0} step="0.01" defaultValue={bill?.amount_boarding ?? ''} aria-label="Amount for boarders" /></div> : null}
      </div>
      <label>Due date</label>
      <input name="due_on" type="date" defaultValue={bill?.due_on ?? ''} aria-label="Due date" />
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )
}

export default async function Bills({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canFinance, canManage } = await getSchool(slug)
  if (!canFinance && !canManage) return (<><h2>Bills &amp; Fees</h2><div className="card">You do not have access to fees.</div></>)
  const { terms, rooms } = await termsAndRooms(supabase, school.id)
  const term = terms.find((x) => x.id === q.term) ?? terms.find((x) => x.is_current) ?? terms[0]
  if (!term) return (<><h2>Bills &amp; Fees</h2><div className="card">Add a term first, under Academics, then Academic Terms.</div></>)
  const { data } = await supabase.from('bills').select('id, term_id, name, classroom_id, applies_to, amount, amount_boarding, compulsory, due_on').eq('school_id', school.id).eq('term_id', term.id).order('compulsory', { ascending: false }).order('name')
  const bills = (data ?? []) as Bill[]
  const boarding = school.boarding_mode !== 'day'
  const room = new Map(rooms.map((r) => [r.id, r.name]))
  return (
    <>
      <h2>Bills &amp; Fees</h2>
      <Notice error={q.error} />
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      {boarding ? <div className="note">Day students and boarders can pay different amounts: open a bill and fill in both amounts, or make a bill that only boarders (or only day students) pay.</div> : null}
      <div className="note">Add the bills for each term. Tuition is compulsory; items like textbooks or excursions can be optional.</div>
      <div className="card">
        <FilterSelect name="term" label="Term" options={terms.map((x) => [x.id, termName(x)] as [string, string])} />
        {canFinance ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            <Modal label="+ New bill" title="New bill">
              <BillForm slug={slug} termId={term.id} rooms={rooms} boarding={boarding} />
            </Modal>
            <form action={copyBills}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="term_id" value={term.id} />
              <button className="btn g">Copy bills from previous term</button>
            </form>
          </div>
        ) : null}
      </div>
      <div className="card">
        <div className="tw">
          <table>
            <thead>
              <tr><th>Bill</th><th>Type</th><th>For</th><th>Amount</th><th>Due date</th><th></th></tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id}>
                  <td>{b.name}</td>
                  <td>{b.compulsory ? 'Compulsory' : 'Optional'}</td>
                  <td>{b.classroom_id ? room.get(b.classroom_id) ?? '—' : 'All classes'}{FOR[b.applies_to] ?? ''}</td>
                  <td>{naira(b.amount)}{b.amount_boarding !== null ? ` · boarders ${naira(b.amount_boarding)}` : ''}</td>
                  <td>{b.due_on ?? '—'}</td>
                  <td>
                    {canFinance ? (
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <Modal label="Edit" title="Edit bill" className="lnk">
                          <BillForm slug={slug} termId={term.id} rooms={rooms} boarding={boarding} bill={b} />
                        </Modal>
                        <form action={deleteBill}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="term_id" value={term.id} />
                          <input type="hidden" name="id" value={b.id} />
                          <button className="lnk" aria-label={`Remove ${b.name}`}>✕</button>
                        </form>
                      </div>
                    ) : null}
                  </td>
                </tr>
              ))}
              {!bills.length ? <tr><td colSpan={6} className="hint">No bills for {termName(term)} yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
