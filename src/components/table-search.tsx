'use client'

// Filters the rows of one table as you type, like the prototype's Search box.
export function TableSearch({ table }: { table: string }) {
  return (
    <input type="text" placeholder="Search…" aria-label="Search" onChange={(e) => {
      const q = e.target.value.trim().toLowerCase()
      document.querySelectorAll<HTMLElement>(`#${table} tbody tr[data-r]`).forEach((tr) => {
        tr.hidden = !!q && !tr.textContent!.toLowerCase().includes(q)
      })
    }} />
  )
}
