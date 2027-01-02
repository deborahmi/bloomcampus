// What each plan includes. This follows the plan lists on the landing page: everything not named here is in
// every plan; these screens and features need Standard or Premium.
export type PlanName = 'basic' | 'standard' | 'premium'
const RANK: Record<string, number> = { basic: 0, standard: 1, premium: 2 }

export const PLAN_MIN: Record<string, 'standard' | 'premium'> = {
  // Standard and Premium
  pay: 'standard', paylog: 'standard', srcpt: 'standard', frules: 'standard', cbt: 'standard', stest: 'standard', qr: 'standard', scan: 'standard',
  notes: 'standard', snotes: 'standard', pnotes: 'standard', news: 'standard', nl: 'standard',
  // Premium only
  idc: 'premium', logins: 'premium', rbrand: 'premium', tcl: 'premium', dmgr: 'premium', tdmg: 'premium', hdmg: 'premium',
  hostels: 'premium', hroll: 'premium', hclear: 'premium', hcheck: 'premium', hroom: 'premium', hexeat: 'premium', hinc: 'premium', hmsg: 'premium', sexeat: 'premium', shmsg: 'premium', exeat: 'premium',
}
// Features that are part of a screen every plan has.
export const FEATURE_MIN = { onlinePay: 'standard', ownDocuments: 'standard', payroll: 'premium' } as const

export const planAllows = (plan: string, need?: string) => !need || (RANK[plan] ?? 0) >= (RANK[need] ?? 0)
export const screenAllowed = (plan: string, key: string) => planAllows(plan, PLAN_MIN[key])
export const planLabel = (p: string) => p.charAt(0).toUpperCase() + p.slice(1)
