'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { markNotificationsRead, myNotifications, type BellItem } from '@/app/notifications'

const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// The bell in the top bar, as in the prototype: a red count of unread notifications, and a list that
// takes you to the right page when you press one. It checks for news when you move between pages,
// at most once every half minute, so it never slows a page down.
export function Bell({ slug }: { slug: string | null }) {
  const [items, setItems] = useState<BellItem[]>([])
  const [open, setOpen] = useState(false)
  const last = useRef(0)
  const box = useRef<HTMLDivElement>(null)
  const path = usePathname()
  const router = useRouter()
  const load = useCallback((force?: boolean) => {
    if (!force && Date.now() - last.current < 30000) return
    last.current = Date.now()
    myNotifications(slug).then(setItems).catch(() => {})
  }, [slug])
  useEffect(() => { load() }, [load, path])
  useEffect(() => {
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const onClick = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onClick)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onClick) }
  }, [open])
  const unread = items.filter((n) => !n.read)
  const read = (ids: string[]) => {
    if (!ids.length) return
    setItems((list) => list.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)))
    markNotificationsRead(ids).catch(() => {})
  }
  const go = (n: BellItem) => {
    read(n.read ? [] : [n.id])
    setOpen(false)
    if (n.go && /^[a-z0-9]+$/.test(n.go)) router.push(slug ? `/school/${slug}/${n.go}` : `/owner/${n.go === 'platform' ? '' : n.go}`)
  }
  return (
    <div ref={box} className="bell noprint">
      <button type="button" className="tab" aria-haspopup="dialog" aria-expanded={open} aria-label={unread.length ? `Notifications, ${unread.length} unread` : 'Notifications'} onClick={() => { setOpen(!open); if (!open) load(true) }}>
        🔔{unread.length ? <span className="bell-n">{unread.length > 9 ? '9+' : unread.length}</span> : null}
      </button>
      {open ? (
        <div className="bell-list" role="dialog" aria-label="Notifications">
          <b>Notifications</b>
          {items.length ? (
            <>
              <div className="bell-items">
                {items.map((n) => (
                  <button key={n.id} type="button" className={n.read ? 'bell-item' : 'bell-item new'} onClick={() => go(n)}>
                    <b>{n.read ? '' : '● '}{n.title}</b>
                    {n.body ? <span className="hint">{n.body}</span> : null}
                    <span className="hint" style={{ fontSize: 11 }}>{when(n.at)}</span>
                  </button>
                ))}
              </div>
              {unread.length ? <button type="button" className="btn g" style={{ padding: '4px 12px' }} onClick={() => read(unread.map((n) => n.id))}>Mark all as read</button> : null}
            </>
          ) : <p className="hint" style={{ margin: '6px 0 0' }}>You have no notifications.</p>}
        </div>
      ) : null}
    </div>
  )
}
