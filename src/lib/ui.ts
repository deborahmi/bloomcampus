export const field = 'rounded-lg border px-3 py-2'
export const label = 'flex flex-col gap-1 text-sm'
export const btn = 'rounded-lg bg-linear-to-br from-brand to-brand-2 px-4 py-2 font-medium text-white'
export const ghost = 'rounded-lg border px-3 py-1.5 text-sm'
export const card = 'rounded-xl border bg-white p-4'
export const day = (d: string | null) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
