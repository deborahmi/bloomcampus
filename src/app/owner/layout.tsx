import { Suspense } from 'react'
import { requireOwner } from '@/lib/auth'
import { ownerMenu } from '@/lib/menu'
import { SideNav } from '@/components/side-nav'
import { SiteBrand } from '@/components/site-brand'
import { Busy } from '@/components/busy'
import { ThemePicker } from '@/components/theme-picker'
import { Loader } from '@/components/loader'
import { Bell } from '@/components/bell'
import '../proto.css'

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bc bc-page">
      <Suspense fallback={<Loader />}>
        <Shell>{children}</Shell>
      </Suspense>
    </div>
  )
}

async function Shell({ children }: { children: React.ReactNode }) {
  await requireOwner()
  return (
    <>
      <div className="top">
        <SiteBrand />
        <div className="tabs"><Bell slug={null} /><ThemePicker /><span className="tab on">Bloom Campus owner</span></div>
      </div>
      <div className="shell">
        <SideNav groups={ownerMenu()} />
        <section className="mp"><Busy>{children}</Busy></section>
      </div>
    </>
  )
}
