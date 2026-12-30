import { Suspense } from 'react'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { signOut } from '../../login/actions'
import { ghost } from '@/lib/ui'

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> }

export default function SchoolLayout({ children, params }: Props) {
  return (
    <Suspense fallback={<p className="p-6 opacity-70">Loading…</p>}>
      <Shell params={params}>{children}</Shell>
    </Suspense>
  )
}

async function Shell({ children, params }: Props) {
  const { slug } = await params
  const { school, canManage } = await getSchool(slug)
  const links = canManage ? [['', 'Overview'], ['terms', 'Terms'], ['classes', 'Classes'], ['subjects', 'Subjects'], ['staff', 'Staff']] : [['', 'Overview']]
  return (
    <div className="mx-auto max-w-5xl p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xl font-semibold">{school.name}</div>
          <div className="text-sm capitalize opacity-70">{school.plan} plan</div>
        </div>
        <form action={signOut}>
          <button className={ghost}>Sign out</button>
        </form>
      </header>
      <nav aria-label="School" className="mt-4 flex flex-wrap gap-2 border-b pb-3 text-sm">
        {links.map(([path, text]) => (
          <Link key={path} href={`/school/${slug}${path ? `/${path}` : ''}`} className={ghost}>
            {text}
          </Link>
        ))}
      </nav>
      <main className="mt-6 flex flex-col gap-6">{children}</main>
    </div>
  )
}
