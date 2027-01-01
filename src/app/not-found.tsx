import Link from 'next/link'
import { Oops, oopsButton, oopsLink } from './oops'

export const metadata = { title: 'Page not found · Bloom Campus' }

// Shown for any address that does not exist.
export default function NotFound() {
  return (
    <Oops code="PAGE NOT FOUND" title="We can’t find that page" text="The link may be old or typed wrongly. Nothing is broken and your records are safe.">
      <Link href="/dashboard" style={oopsButton}>Go to my portal</Link>
      <Link href="/" style={oopsLink}>Bloom Campus home</Link>
    </Oops>
  )
}
