'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { showBusy } from './busy'

// A dropdown that filters the list as soon as you choose, like the prototype's Class and Status boxes.
export function FilterSelect({ name, label, options }: { name: string; label: string; options: [string, string][] }) {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  return (
    <div>
      <label htmlFor={`fs-${name}`}>{label}</label>
      <select id={`fs-${name}`} value={params.get(name) ?? ''} onChange={(e) => {
        const next = new URLSearchParams(params)
        next.delete('error')
        if (e.target.value) next.set(name, e.target.value)
        else next.delete(name)
        if ((next.get(name) ?? '') !== (params.get(name) ?? '')) showBusy()
        router.replace(`${path}?${next}`)
      }}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </div>
  )
}
