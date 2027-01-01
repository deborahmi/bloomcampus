// What happens when a school has not fully paid Bloom Campus for the term. No database code here.
export const GRACE_DAYS = 14
export const PAUSED = 'online tests (CBT), report cards, ID cards and letters'
export type Standing = { locked: boolean; owing: number; left: number; graceEnds: string | null }

const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10)

// Nothing is paused in the first two weeks of the term, while nothing is owed, or while a bank transfer
// that would cover what is owed is still being checked by Bloom Campus.
export function standing(b: { term?: { starts_on: string } | null; rate: number; left: number; waiting: number }, today: string): Standing {
  if (!b.term || b.left <= 0) return { locked: false, owing: 0, left: 0, graceEnds: null }
  const owing = b.left * b.rate
  const graceEnds = addDays(b.term.starts_on, GRACE_DAYS)
  return { locked: today > graceEnds && b.waiting < owing, owing, left: b.left, graceEnds }
}
