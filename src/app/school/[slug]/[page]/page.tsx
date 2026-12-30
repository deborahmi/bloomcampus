import { notFound } from 'next/navigation'
import { pageTitle } from '@/lib/menu'

export default async function Soon({ params }: { params: Promise<{ page: string }> }) {
  const { page } = await params
  const title = pageTitle(page)
  if (!title) notFound()
  return (
    <>
      <h2>{title}</h2>
      <div className="card">
        <b>This page is being built.</b>
        <p className="hint" style={{ margin: '6px 0 0' }}>It is in the prototype and will work here soon. Nothing you do elsewhere depends on it yet.</p>
      </div>
    </>
  )
}
