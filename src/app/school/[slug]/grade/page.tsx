import { getSchool } from '@/lib/school'
import { DEFAULT_SCHEME, type Scheme, caParts } from '@/lib/grading'
import { Modal } from '@/components/modal'
import { copyScheme, deleteScheme, saveScheme } from '../academics'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string }> }
type Opt = { id: string; name: string }

function SchemeForm({ slug, scheme, rooms, subjects, year }: { slug: string; scheme?: Scheme; rooms: Opt[]; subjects: Opt[]; year: number }) {
  const s = scheme ?? DEFAULT_SCHEME
  return (
    <form action={saveScheme}>
      <input type="hidden" name="slug" value={slug} />
      {scheme ? <input type="hidden" name="id" value={scheme.id} /> : null}
      <div className="row">
        <div>
          <label>Class</label>
          <select name="classroom_id" defaultValue={s.classroom_id ?? ''} aria-label="Class">
            <option value="">All classes</option>
            {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
        <div>
          <label>Subject</label>
          <select name="subject_id" defaultValue={s.subject_id ?? ''} aria-label="Subject">
            <option value="">All subjects</option>
            {subjects.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </div>
      </div>
      <div className="row">
        <div><label>Start Year</label><input name="from_year" type="number" defaultValue={scheme ? s.from_year : year} aria-label="Start year" /></div>
        <div><label>Until</label><input name="to_year" type="text" placeholder="Eternity" defaultValue={s.to_year ?? ''} aria-label="Until year" /></div>
      </div>
      <div className="row">
        <div><label>1st CA is out of</label><input name="ca1_max" type="number" min={0} max={100} defaultValue={Number(s.ca1_max)} aria-label="1st CA marks" /></div>
        <div><label>2nd CA is out of</label><input name="ca2_max" type="number" min={0} max={100} defaultValue={Number(s.ca2_max ?? 0)} aria-label="2nd CA marks" /></div>
        <div><label>3rd CA is out of</label><input name="ca3_max" type="number" min={0} max={100} defaultValue={Number(s.ca3_max ?? 0)} aria-label="3rd CA marks" /></div>
        <div><label>Exam is out of</label><input name="exam_max" type="number" min={1} max={100} defaultValue={Number(s.exam_max)} aria-label="Exam marks" /></div>
      </div>
      <p className="hint" style={{ margin: '6px 0 0' }}>Leave a CA at 0 if your school does not use it. One CA and an exam: 30, 0, 0, 70. Two CAs: 15, 15, 0, 70. Three CAs: 10, 10, 10, 70. They must add up to 100.</p>
      <p style={{ margin: '12px 0 0' }}><b>Overwrite maximum scores and remarks</b></p>
      <p className="hint">Except for A+, you can skip a grade by setting its upper limit as 0</p>
      {s.bands.map((b, i) => (
        <div key={b.grade} style={{ display: 'grid', gridTemplateColumns: '34px 90px 1fr', gap: 8, alignItems: 'center', marginBottom: 6 }}>
          <span style={{ fontWeight: 700 }}>{b.grade}.</span>
          <input name={`max${i}`} type="number" min={0} max={100} defaultValue={b.max} aria-label={`${b.grade} upper limit`} readOnly={i === 0} />
          <input name={`remark${i}`} type="text" defaultValue={b.remark} aria-label={`${b.grade} remark`} />
        </div>
      ))}
      <p style={{ margin: '12px 0 0' }}><button className="btn">Save</button></p>
    </form>
  )
}

export default async function Grading({ params, searchParams }: Props) {
  const { slug } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: schemes }, { data: rooms }, { data: subjects }] = await Promise.all([
    supabase.from('grading_schemes').select('id, classroom_id, subject_id, from_year, to_year, ca1_max, ca2_max, ca3_max, exam_max, bands').eq('school_id', school.id).order('from_year'),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('subjects').select('id, name').eq('school_id', school.id).order('name'),
  ])
  const list = (schemes ?? []) as Scheme[]
  const name = (items: Opt[] | null, id: string | null, all: string) => (id ? items?.find((x) => x.id === id)?.name ?? '—' : all)
  const year = new Date().getFullYear()
  const cards = list.length ? list : [DEFAULT_SCHEME]
  return (
    <>
      <h2>Grading System</h2>
      <Notice error={error} />
      <div className="note">Set the marks and grade bands for all subjects, one class or one subject. The most specific setup is used.</div>
      {canManage ? (
        <p>
          <Modal label="+ Add grade band" title="Add grade band" wide>
            <SchemeForm slug={slug} rooms={rooms ?? []} subjects={subjects ?? []} year={year} />
          </Modal>
        </p>
      ) : null}
      {cards.map((s) => (
        <div key={s.id} className="card">
          <b>{name(rooms, s.classroom_id, 'All classes')} || {name(subjects, s.subject_id, 'All subjects')}</b>
          <div>{s.id === 'default' ? 'Built-in default, used until you add your own' : <>{s.from_year} -&gt; {s.to_year ?? 'Eternity'}</>}</div>
          <div className="hint"><b>{caParts(s).map((c) => `${c.label}: ${c.max}%`).join(' ')} Exam: {Number(s.exam_max)}%</b></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(210px,1fr))', gap: '2px 14px', margin: '8px 0', fontSize: 14 }}>
            {s.bands.filter((b) => b.max > 0).map((b) => <div key={b.grade}>{b.grade}. Max: {b.max} || {b.remark}</div>)}
          </div>
          {canManage && s.id !== 'default' ? (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <form action={copyScheme}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={s.id} />
                <button className="btn g">Duplicate</button>
              </form>
              <Modal label="✎ Edit" title="Edit grade band" className="btn g" wide>
                <SchemeForm slug={slug} scheme={s} rooms={rooms ?? []} subjects={subjects ?? []} year={year} />
              </Modal>
              <form action={deleteScheme}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={s.id} />
                <button className="btn g" aria-label="Delete this grading set-up">🗑</button>
              </form>
            </div>
          ) : null}
        </div>
      ))}
    </>
  )
}
