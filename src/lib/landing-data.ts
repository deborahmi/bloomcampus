import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { createAdminClient } from './supabase/admin'
import { ORIGINAL, landingOf, type Landing } from './landing'
import { ratesOf } from './rates'

// The plan cards always show the prices schools are really charged.
const priced = (c: Landing, price: Record<string, number>): Landing => ({ ...c, pricing: { ...c.pricing, plans: c.pricing.plans.map((p) => ({ ...p, price: price[p.name.toLowerCase()] ?? p.price })) } })

// The landing page's wording as the owner last saved it. It is kept ready so the page opens at once, and
// refreshed the moment the owner saves. If it cannot be read, the original wording is used.
export async function landingContent(): Promise<Landing> {
  'use cache'
  cacheTag('landing')
  cacheLife('minutes')
  try {
    const { data } = await createAdminClient().from('platform_settings').select('content, rates').maybeSingle()
    return priced(data?.content ? landingOf(data.content) : ORIGINAL, ratesOf(data?.rates))
  } catch {
    return ORIGINAL
  }
}
