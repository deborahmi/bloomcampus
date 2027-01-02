import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { Scanner } from './scanner'

export default async function Scan({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { roles, isOwner, canManage } = await getSchool(slug)
  if (!isOwner && !roles.some((r) => r !== 'student')) return (<><h2>Scan QR codes</h2><div className="card">Only staff can scan.</div></>)
  return (
    <>
      <h2>Scan QR codes</h2>
      <p><Link href={`/school/${slug}/qr`}>← QR LogBook</Link></p>
      <div className="note">
        Scan a student’s ID card to mark them present for today (late if it is after the first period starts).{' '}
        {canManage ? 'Scan a staff code to clock them in or out.' : 'You can mark the students of the class you are class teacher of.'}{' '}
        Student codes are on the back of their ID cards.{canManage ? <> Staff codes are printed from <Link href={`/school/${slug}/scan/codes`}>Staff QR codes</Link>.</> : null}
      </div>
      <Scanner slug={slug} />
    </>
  )
}
