import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { qrText } from '@/lib/qr'
import { qrSvg } from '@/lib/qr-svg'
import { PrintButton } from '@/components/print-button'

// A sheet of staff QR codes to print, cut out and hand to each member of staff.
export default async function StaffCodes({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) return (<><h2>Staff QR codes</h2><div className="card">Only the school’s management can print staff codes.</div></>)
  const { data: staff } = await supabase.from('staff').select('id, title, first_name, surname, position').eq('school_id', school.id).eq('status', 'active').order('surname').order('first_name').limit(1000)
  const codes = await Promise.all((staff ?? []).map((s) => qrSvg(qrText('staff', s.id))))
  return (
    <>
      <h2 className="noprint">Staff QR codes</h2>
      <p className="noprint"><Link href={`/school/${slug}/scan`}>← Scan QR codes</Link> · <PrintButton label="🖨 Print" /></p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 12 }}>
        {(staff ?? []).map((s, i) => (
          <div key={s.id} style={{ background: '#fff', color: '#111', border: '1px solid #bbb', borderRadius: 10, padding: 10, textAlign: 'center', breakInside: 'avoid' }}>
            <div style={{ width: 120, height: 120, margin: '0 auto' }} dangerouslySetInnerHTML={{ __html: codes[i] }} />
            <b style={{ display: 'block', marginTop: 6, fontSize: 13 }}>{s.title ? `${s.title}. ` : ''}{s.first_name} {s.surname}</b>
            <span style={{ fontSize: 11, color: '#555' }}>{s.position || 'Staff'} · {school.name}</span>
          </div>
        ))}
      </div>
      {!staff?.length ? <div className="card">No active staff yet.</div> : null}
    </>
  )
}
