import { Suspense } from 'react'
import { requireOwner } from '@/lib/auth'
import { ownerMenu } from '@/lib/menu'
import { SideNav } from '@/components/side-nav'
import { Brand } from '@/components/brand'
import '../proto.css'

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bc bc-page">
      <Suspense fallback={<p style={{ padding: 16 }}>Loading…</p>}>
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
        <Brand />
        <div className="tabs"><span className="tab on">Bloom Campus owner</span></div>
      </div>
      <div className="shell">
        <SideNav groups={ownerMenu()} />
        <section className="mp">{children}</section>
      </div>
    </>
  )
}
