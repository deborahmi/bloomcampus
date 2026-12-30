import 'server-only'
import { headers } from 'next/headers'

// The site's own address as the visitor sees it, for links that people copy and send to others.
export async function siteOrigin() {
  const h = await headers()
  return `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host') ?? ''}`
}
