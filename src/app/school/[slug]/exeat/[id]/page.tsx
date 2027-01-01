import { notFound } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { lagos, passNo } from '@/lib/boarding'
import { logoUrl } from '@/lib/logo'
import { PrintButton } from '@/components/print-button'

// The printable pass. The database only hands it to the student it belongs to, their hostel's staff and management.
export default async function ExeatPass({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params
  const { supabase, school } = await getSchool(slug)
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound()
  const { data: e } = await supabase.from('exeats').select('pass_no, student_id, hostel_id, leave_at, back_at, destination, reason, contact, status, decided_by').eq('school_id', school.id).eq('id', id).maybeSingle()
  if (!e || !['Approved', 'Left', 'Returned'].includes(e.status)) notFound()
  const [{ data: pupil }, { data: hostel }, { data: prof }] = await Promise.all([
    supabase.from('students').select('first_name, surname, admission_no, classroom_id').eq('id', e.student_id).maybeSingle(),
    supabase.from('hostels').select('name').eq('id', e.hostel_id).maybeSingle(),
    supabase.from('schools').select('profile').eq('id', school.id).single(),
  ])
  const { data: room } = pupil ? await supabase.from('classrooms').select('name').eq('id', pupil.classroom_id).maybeSingle() : { data: null }
  const c1 = typeof (prof?.profile as { c1?: unknown } | null)?.c1 === 'string' && /^#[0-9a-f]{6}$/i.test((prof!.profile as { c1: string }).c1) ? (prof!.profile as { c1: string }).c1 : '#7a1f3d'
  const logo = logoUrl(prof?.profile)
  return (
    <>
      <p className="noprint"><PrintButton label="🖨 Print" /></p>
      <div style={{ background: '#fff', color: '#111', padding: 18, border: `2px solid ${c1}`, borderRadius: 12, maxWidth: 420, margin: '0 auto', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
        <div style={{ textAlign: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- the school's own logo from its storage */}
          {logo ? <img src={logo} alt="" style={{ display: 'block', width: 48, height: 48, objectFit: 'contain', margin: '0 auto 4px' }} /> : null}
          <b style={{ fontSize: 17 }}>{school.name}</b><br />
          <span style={{ color: c1, fontWeight: 800 }}>EXEAT PASS</span> · {passNo(e.pass_no)}
        </div>
        <hr style={{ margin: '10px 0' }} />
        <div><b>{pupil ? `${pupil.first_name} ${pupil.surname}` : 'Student'}</b> · {room?.name ?? ''}{pupil ? ` · ${pupil.admission_no}` : ''}</div>
        <div style={{ lineHeight: 1.7, marginTop: 6 }}>
          Hostel: {hostel?.name ?? '—'}<br />
          Leave: {lagos(e.leave_at)}<br />
          Back by: {lagos(e.back_at)}<br />
          Going to: {e.destination}<br />
          Reason: {e.reason}{e.contact ? <><br />Guardian phone: {e.contact}</> : null}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'end', marginTop: 12, fontSize: 12 }}>
          <div>Status: <b>{e.status}</b></div>
          <div style={{ textAlign: 'right' }}>Approved by<br /><b>{e.decided_by ?? ''}</b></div>
        </div>
      </div>
    </>
  )
}
