import { getSchool } from '@/lib/school'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { photoUrls } from '@/lib/photos'
import { FilterSelect } from '@/components/filter-select'
import { PrintButton } from '@/components/print-button'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ class?: string; student?: string }> }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
// A bank-card-sized ID card: 85.6 mm by 54 mm.
const card = { width: '85.6mm', height: '54mm', borderRadius: '3mm', overflow: 'hidden', border: '1px solid #bbb', background: '#fff', color: '#111', fontSize: '8.5pt', lineHeight: 1.25, boxSizing: 'border-box', breakInside: 'avoid' } as const

export default async function MakeIdCards({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school } = await getSchool(slug)
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>Make ID-Cards</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  const [{ data: everyRoom }, { data: prof }] = await Promise.all([
    supabase.from('classrooms').select('id, name, level').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const room = rooms.find((r) => r.id === q.class) ?? rooms[0]
  if (!room) return (<><h2>Make ID-Cards</h2><div className="card">Add classrooms first.</div></>)
  const p = (prof?.profile ?? {}) as Record<string, unknown>
  const v = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
  const c1 = /^#[0-9a-f]{6}$/i.test(v('c1')) ? v('c1') : '#7a1f3d'
  const c2 = /^#[0-9a-f]{6}$/i.test(v('c2')) ? v('c2') : '#f0b429'
  const { data: all } = await supabase.from('students').select('id, admission_no, surname, first_name, other_name, gender, photo_path, parents ( name, phone )').eq('school_id', school.id).eq('classroom_id', room.id).eq('status', 'active').order('surname').order('first_name')
  const students = (all ?? []).filter((s) => !q.student || s.id === q.student)
  const pics = await photoUrls(students.map((s) => s.photo_path))
  return (
    <>
      <h2 className="noprint">Make ID-Cards</h2>
      <div className="card noprint">
        <div className="row">
          <FilterSelect name="class" label="Class" shown={room.id} options={rooms.map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="student" label="Student" options={[['', `Whole class (${all?.length ?? 0})`], ...(all ?? []).map((s) => [s.id, `${s.first_name} ${s.surname}`] as [string, string])]} />
        </div>
        <p style={{ margin: '12px 0 0' }}><PrintButton label="🖨 Print these cards" /></p>
        <p className="hint" style={{ margin: '8px 0 0' }}>Each card prints at bank-card size, front and back side by side; cut them out and fold or glue. To save them as a file, choose “Save as PDF” in the print window. Add or change a passport photo under People, then Students &amp; Pupils. The school’s address and colours come from the School Profile.</p>
      </div>
      {students.map((s) => {
        const name = [s.first_name, s.other_name, s.surname].filter(Boolean).join(' ')
        const parent = (Array.isArray(s.parents) ? s.parents[0] : s.parents) as { name: string; phone: string | null } | null
        const pic = pics.get(s.photo_path ?? '')
        return (
          <div key={s.id} style={{ display: 'flex', gap: '4mm', flexWrap: 'wrap', margin: '0 0 5mm', breakInside: 'avoid' }}>
            <div style={card}>
              <div style={{ background: `linear-gradient(135deg, ${c1}, ${c2})`, color: '#fff', padding: '2.2mm 3mm', fontWeight: 800, fontSize: '9.5pt', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>{school.name}</div>
              <div style={{ display: 'flex', gap: '3mm', padding: '3mm' }}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link */}
                {pic ? <img src={pic} alt={`Passport photo of ${name}`} style={{ width: '24mm', height: '30mm', flexShrink: 0, objectFit: 'cover', borderRadius: '1.5mm', border: '1px solid #ccc' }} /> : <div style={{ width: '24mm', height: '30mm', flexShrink: 0, borderRadius: '1.5mm', border: '1px dashed #999', display: 'grid', placeItems: 'center', fontSize: '7pt', color: '#666', textAlign: 'center' }}>Passport photo</div>}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: '11pt', overflowWrap: 'anywhere' }}>{name}</div>
                  <div style={{ marginTop: '1mm' }}>{room.name} · {cap(room.level)}</div>
                  <div style={{ marginTop: '2mm' }}>Admission No: <b>{s.admission_no}</b></div>
                  <div style={{ marginTop: '1mm', color: '#555', fontSize: '7.5pt' }}>STUDENT IDENTITY CARD</div>
                </div>
              </div>
            </div>
            <div style={{ ...card, padding: '3mm' }}>
              <b>{school.name}</b>
              {v('loc') ? <div>{v('loc')}</div> : null}
              {v('phone') ? <div>{v('phone')}</div> : null}
              <hr style={{ border: 0, borderTop: '1px solid #ccc', margin: '1.5mm 0' }} />
              <div><b>Gender:</b> {s.gender}</div>
              <div><b>Parent / guardian:</b> {parent?.name ?? '—'}</div>
              <div><b>Phone:</b> {parent?.phone ?? '—'}</div>
              <div style={{ marginTop: '5mm', borderTop: '1px solid #333', width: '34mm', fontSize: '7pt', paddingTop: '0.5mm' }}>Principal / Head teacher</div>
              <div style={{ marginTop: '1.5mm', fontSize: '6.5pt', color: '#444' }}>This card is the property of the school. If found, please return it to the address above.</div>
            </div>
          </div>
        )
      })}
      {!students.length ? <div className="card">No active students in {room.name}.</div> : null}
    </>
  )
}
