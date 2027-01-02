// The next admission number after one already used: the digits at the end go up by one and everything before
// them (a prefix such as "SEC/2026/") is kept. "0041" gives "0042"; "SEC/2026/099" gives "SEC/2026/100".
export function nextAdmissionNo(last: string): string {
  const m = /^(.*?)(\d+)$/.exec(last.trim())
  if (!m) return ''
  return `${m[1]}${String(BigInt(m[2]) + BigInt(1)).padStart(m[2].length, '0')}`
}
// Secondary classes keep their own run of numbers; nursery and primary share one.
export const numberSeries = (level: string) => (level === 'secondary' ? 'secondary' : 'junior')
