import { qrText } from '@/lib/qr'
import { qrSvg } from '@/lib/qr-svg'
import { stripes } from '@/lib/colour'
import { planGate } from '../plan-gate'
import { fullAddress, inkOn } from '@/lib/colour'
import { getSchool } from '@/lib/school'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { photoUrls } from '@/lib/photos'
import { cardDesign, logoUrl } from '@/lib/logo'
import { FilterSelect } from '@/components/filter-select'
import { PrintButton } from '@/components/print-button'
import { Modal } from '@/components/modal'
import { resetIdCard, saveIdCard } from '../branding'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string; class?: string; student?: string }> }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export default async function MakeIdCards({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canAdmin } = await getSchool(slug)
  const gate = await planGate(slug, 'ID cards')
  if (gate) return gate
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
  const d = cardDesign(p)
  const logo = d.logo ? logoUrl(p) : null
  const tall = d.orientation === 'portrait'
  // A bank-card-sized ID card: 85.6 mm by 54 mm, either way up.
  const card = { width: tall ? '54mm' : '85.6mm', height: tall ? '85.6mm' : '54mm', borderRadius: '3mm', overflow: 'hidden', border: '1px solid #bbb', background: '#fff', color: '#111', fontSize: '8.5pt', lineHeight: 1.25, boxSizing: 'border-box', breakInside: 'avoid', flexShrink: 0 } as const
  const band = { background: `linear-gradient(135deg, ${d.c1}, ${d.c2})`, ...(d.colours.length > 2 ? { borderBottom: '4px solid', borderImage: `${stripes(d.colours)} 1` } : {}), color: inkOn(d.c1), fontWeight: 800, fontSize: tall ? '8.5pt' : '9.5pt', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', display: 'flex', alignItems: 'center', gap: '2mm', padding: tall ? '1.8mm 2.5mm' : '2.2mm 3mm', flexDirection: tall ? 'column' : 'row', textAlign: tall ? 'center' : 'left' } as const
  const photo = { width: tall ? '23mm' : '24mm', height: tall ? '28mm' : '30mm', flexShrink: 0, objectFit: 'cover', borderRadius: '1.5mm', border: '1px solid #ccc' } as const
  const { data: all } = await supabase.from('students').select('id, admission_no, surname, first_name, other_name, gender, photo_path, parents ( name, phone )').eq('school_id', school.id).eq('classroom_id', room.id).eq('status', 'active').order('surname').order('first_name')
  const students = (all ?? []).filter((s) => !q.student || s.id === q.student)
  const pics = await photoUrls(students.map((s) => s.photo_path))
  // Each card carries the student's own code, for scanning at the gate.
  const codes = new Map(await Promise.all(students.map(async (s) => [s.id, await qrSvg(qrText('student', s.id))] as [string, string])))
  /* eslint-disable @next/next/no-img-element -- logos come from the school's own storage, photos from short-lived private links */
  const logoMark = logo ? <img src={logo} alt="" style={{ width: tall ? '9mm' : '8mm', height: tall ? '9mm' : '8mm', objectFit: 'contain', background: '#fff', borderRadius: '1.5mm', padding: '0.5mm', flexShrink: 0 }} /> : null
  return (
    <>
      <h2 className="noprint">Make ID-Cards</h2>
      <div className="noprint"><Notice error={q.error} />{q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}</div>
      <div className="card noprint">
        <div className="row">
          <FilterSelect name="class" label="Class" shown={room.id} options={rooms.map((r) => [r.id, r.name] as [string, string])} />
          <FilterSelect name="student" label="Student" options={[['', `Whole class (${all?.length ?? 0})`], ...(all ?? []).map((s) => [s.id, `${s.first_name} ${s.surname}`] as [string, string])]} />
        </div>
        <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <PrintButton label="🖨 Print these cards" />
          {canAdmin ? (
            <Modal label="✎ Edit ID card" title="Edit the ID card" className="btn g" wide>
              <form action={saveIdCard}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="class" value={room.id} />
                <input type="hidden" name="student" value={q.student ?? ''} />
                <div className="row">
                  <div>
                    <label htmlFor="ic-o">Shape</label>
                    <select id="ic-o" name="orientation" defaultValue={d.orientation}>
                      <option value="landscape">Landscape (wide)</option>
                      <option value="portrait">Portrait (tall)</option>
                    </select>
                  </div>
                  <div><label htmlFor="ic-t">Words under the details</label><input id="ic-t" name="title" type="text" maxLength={40} defaultValue={d.title} /></div>
                </div>
                <p className="hint" style={{ margin: '10px 0 0' }}>The card uses your school colours. To change them, open School Profile.</p>
                <fieldset style={{ border: 0, padding: 0, margin: '10px 0 0' }}>
                  <legend style={{ fontWeight: 600 }}>What to show</legend>
                  <label className="chk"><input type="checkbox" name="logo" defaultChecked={d.logo} /> School logo {logoUrl(p) ? null : <span className="hint">(add one on the School Profile first)</span>}</label>
                  <label className="chk"><input type="checkbox" name="address" defaultChecked={d.address} /> School address and phone on the back</label>
                  <label className="chk"><input type="checkbox" name="gender" defaultChecked={d.gender} /> Gender</label>
                  <label className="chk"><input type="checkbox" name="parent" defaultChecked={d.parent} /> Parent or guardian and their phone</label>
                </fieldset>
                <label htmlFor="ic-s">Who signs the card (leave empty for no signature line)</label>
                <input id="ic-s" name="signer" type="text" maxLength={40} defaultValue={d.signer} />
                <label htmlFor="ic-n">Note at the bottom of the back</label>
                <textarea id="ic-n" name="note" rows={2} maxLength={160} defaultValue={d.note} />
                <p style={{ margin: '12px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn">Save design</button>
                  <button className="btn g" formAction={resetIdCard}>Put back the standard design</button>
                </p>
              </form>
            </Modal>
          ) : null}
        </p>
        <p className="hint" style={{ margin: '8px 0 0' }}>Each card prints at bank-card size, front and back side by side; cut them out and fold or glue. To save them as a file, choose “Save as PDF” in the print window. Add passport photos under People, then Students &amp; Pupils, and the logo on the School Profile.{canAdmin ? '' : ' Only the school admin can change the card’s design.'}</p>
      </div>
      {students.map((s) => {
        const name = [s.first_name, s.other_name, s.surname].filter(Boolean).join(' ')
        const parent = (Array.isArray(s.parents) ? s.parents[0] : s.parents) as { name: string; phone: string | null } | null
        const pic = pics.get(s.photo_path ?? '')
        const face = pic ? <img src={pic} alt={`Passport photo of ${name}`} style={photo} /> : <div style={{ ...photo, border: '1px dashed #999', display: 'grid', placeItems: 'center', fontSize: '7pt', color: '#666', textAlign: 'center' }}>Passport photo</div>
        return (
          <div key={s.id} style={{ display: 'flex', gap: '4mm', flexWrap: 'wrap', margin: '0 0 5mm', breakInside: 'avoid' }}>
            <div style={card}>
              <div style={band}>{logoMark}<span style={{ overflowWrap: 'anywhere' }}>{school.name}</span></div>
              <div style={{ display: 'flex', gap: tall ? '2mm' : '3mm', padding: '3mm', flexDirection: tall ? 'column' : 'row', alignItems: tall ? 'center' : 'flex-start', textAlign: tall ? 'center' : 'left' }}>
                {face}
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: tall ? '10pt' : '11pt', overflowWrap: 'anywhere' }}>{name}</div>
                  <div style={{ marginTop: '1mm' }}>{room.name} · {cap(room.level)}</div>
                  <div style={{ marginTop: tall ? '1mm' : '2mm' }}>Admission No: <b>{s.admission_no}</b></div>
                  {d.title ? <div style={{ marginTop: '1mm', color: '#555', fontSize: '7.5pt' }}>{d.title}</div> : null}
                </div>
              </div>
            </div>
            <div style={{ ...card, padding: '3mm', display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', gap: '2mm', alignItems: 'center' }}>{logo ? <img src={logo} alt="" style={{ width: '8mm', height: '8mm', objectFit: 'contain', flexShrink: 0 }} /> : null}<b style={{ overflowWrap: 'anywhere' }}>{school.name}</b></div>
              {d.address && fullAddress(p) ? <div>{fullAddress(p)}</div> : null}
              {d.address && v('phone') ? <div>{v('phone')}</div> : null}
              {d.gender || d.parent ? <hr style={{ border: 0, borderTop: '1px solid #ccc', margin: '1.5mm 0', width: '100%' }} /> : null}
              {d.gender ? <div><b>Gender:</b> {s.gender}</div> : null}
              {d.parent ? <div><b>Parent / guardian:</b> {parent?.name ?? '—'}</div> : null}
              {d.parent ? <div><b>Phone:</b> {parent?.phone ?? '—'}</div> : null}
              <div style={{ marginTop: 'auto', display: 'flex', gap: '2mm', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <div style={{ minWidth: 0 }}>
                {d.signer ? <div style={{ borderTop: '1px solid #333', width: '34mm', maxWidth: '100%', fontSize: '7pt', paddingTop: '0.5mm' }}>{d.signer}</div> : null}
                {d.note ? <div style={{ marginTop: '1.5mm', fontSize: '6.5pt', color: '#444' }}>{d.note}</div> : null}
                </div>
                <div aria-label="QR code for attendance" style={{ width: '17mm', height: '17mm', flexShrink: 0 }} dangerouslySetInnerHTML={{ __html: codes.get(s.id) ?? '' }} />
              </div>
            </div>
          </div>
        )
      })}
      {!students.length ? <div className="card">No active students in {room.name}.</div> : null}
    </>
  )
}
