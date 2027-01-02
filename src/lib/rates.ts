import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { createAdminClient } from './supabase/admin'
import { RATE } from './plans'

// A price the owner typed is used only if it is a sensible whole number of naira.
export function ratesOf(raw: unknown): Record<string, number> {
  const r = (raw ?? {}) as Record<string, unknown>
  return Object.fromEntries(Object.entries(RATE).map(([plan, standard]) => {
    const n = Math.round(Number(r[plan]))
    return [plan, r[plan] !== null && r[plan] !== undefined && r[plan] !== '' && Number.isFinite(n) && n >= 0 && n <= 1000000 ? n : standard]
  }))
}

// The price of each plan per student per term, as the owner last set it. Kept ready for a minute at a time
// and refreshed the moment the owner saves. If it cannot be read, the standard prices are used.
export async function rates(): Promise<Record<string, number>> {
  'use cache'
  cacheTag('landing')
  cacheLife('minutes')
  try {
    const { data } = await createAdminClient().from('platform_settings').select('rates').maybeSingle()
    return ratesOf(data?.rates)
  } catch {
    return { ...RATE }
  }
}
