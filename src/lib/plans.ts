// Bloom Campus prices: per student, per term. A billing term is 124 days.
export const RATE: Record<string, number> = { basic: 300, standard: 600, premium: 1000 }
export const TERM_DAYS = 124
export const naira = (n: number) => `₦${Math.round(Number(n)).toLocaleString('en-NG')}`
export const termName = (t: { term_no: number; session_year: number }) => `${['First', 'Second', 'Third'][t.term_no - 1]} Term ${t.session_year}/${String(t.session_year + 1).slice(2)}`
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
