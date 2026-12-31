'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { signOut } from '@/app/login/actions'

export type NavGroup = { title: string; items: { key: string; text: string; href: string; built: boolean; isNew?: boolean }[] }

export function SideNav({ groups }: { groups: NavGroup[] }) {
  const path = usePathname()
  const current = groups.findIndex((g) => g.items.some((i) => i.href === path))
  const [open, setOpen] = useState<number | null>(null)
  const [menu, setMenu] = useState(false)
  const shown = open ?? (current < 0 ? 0 : current)
  return (
    <>
      <button type="button" className="tab" id="mb" aria-expanded={menu} aria-controls="side" onClick={() => setMenu(!menu)} style={{ position: 'fixed', top: 8, left: 14, zIndex: 13 }}>{menu ? '✕ Close' : '☰ Menu'}</button>
      {menu ? <div className="side-back" onClick={() => setMenu(false)} aria-hidden="true" /> : null}
      <nav className={`side${menu ? ' open' : ''}`} id="side" aria-label="Main menu">
        {groups.map((g, n) => (
          <div key={g.title}>
            <button type="button" className="gh" aria-expanded={shown === n} onClick={() => setOpen(shown === n ? -1 : n)}>
              {g.title}
              <i aria-hidden="true">{shown === n ? '▾' : '▸'}</i>
            </button>
            {shown === n ? (
              <div className="sub">
                {g.items.map((i) =>
                  i.key === 'out' ? (
                    <form key={i.key} action={signOut}>
                      <button>{i.text}</button>
                    </form>
                  ) : (
                    <Link key={i.key} href={i.href} className={`${i.href === path ? 'on' : ''}${i.built ? '' : ' soon'}`} aria-current={i.href === path ? 'page' : undefined} onClick={() => setMenu(false)}>
                      {i.text}
                      {i.isNew ? <span className="nw">NEW</span> : null}
                    </Link>
                  )
                )}
              </div>
            ) : null}
          </div>
        ))}
      </nav>
    </>
  )
}
