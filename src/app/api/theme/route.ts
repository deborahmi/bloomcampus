import { createAdminClient } from '@/lib/supabase/admin'
import { publicTheme } from '@/lib/site-theme'

// The colour rule and today's event, for every visitor (signed in or not). Nothing private is in it.
export async function GET() {
  let raw: unknown = {}
  try {
    const { data } = await createAdminClient().from('platform_settings').select('theme').maybeSingle()
    raw = data?.theme ?? {}
  } catch { /* no secret key on this server: the website simply keeps its normal colours */ }
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
  return Response.json(publicTheme(raw, today), { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=60' } })
}
