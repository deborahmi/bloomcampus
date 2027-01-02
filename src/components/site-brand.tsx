import { landingContent } from '@/lib/landing-data'
import { Brand } from './brand'

// The logo with the website's current name, for the top bar of every portal.
export async function SiteBrand() {
  const { labels } = await landingContent()
  return <Brand name={labels.siteName} />
}
