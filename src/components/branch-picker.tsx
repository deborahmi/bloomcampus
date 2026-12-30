'use client'

import { useRouter } from 'next/navigation'

// Lets someone who belongs to more than one branch move between them.
export function BranchPicker({ current, branches }: { current: string; branches: { slug: string; label: string }[] }) {
  const router = useRouter()
  return (
    <select aria-label="Branch" value={current} onChange={(e) => router.push(`/school/${e.target.value}`)} style={{ width: 'auto', padding: '6px 9px', borderRadius: 999, fontSize: 14 }}>
      {branches.map((b) => <option key={b.slug} value={b.slug}>{b.label}</option>)}
    </select>
  )
}
