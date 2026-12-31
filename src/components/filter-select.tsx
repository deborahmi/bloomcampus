'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'

// A dropdown that filters the list as soon as you choose, like the prototype's Class and Status boxes.
// `shown` is what the page is actually showing when the address does not say (the first class, for example).
export function FilterSelect({ name, label, options, shown }: { name: string; label: string; options: [string, string][]; shown?: string }) {
  const router = useRouter()
  const path = usePathname()
  const params = useSearchParams()
  return (
    <div>
      <label htmlFor={`fs-${name}`}>{label}</label>
      <select id={`fs-${name}`} value={params.get(name) ?? shown ?? ''} onChange={(e) => {
        const next = new URLSearchParams(params)
        next.delete('error')
        next.delete('ok')
        if (e.target.value) next.set(name, e.target.value)
        else next.delete(name)
        router.replace(`${path}?${next}`)
      }}>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    </div>
  )
}
