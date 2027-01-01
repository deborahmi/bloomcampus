'use client'
import { Oops, oopsButton, oopsLink } from '@/app/oops'

// Shown when a page fails while loading. The school menu stays on screen where there is one.
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  const ref = (error as { digest?: string } | null)?.digest
  return (
    <Oops code="SOMETHING WENT WRONG" title="This page didn’t load" text={`It is usually the internet connection. Try again in a moment. Nothing you saved earlier is lost.${ref ? ` If it keeps happening, give your school admin this code: ${ref}` : ''}`}>
      <button type="button" onClick={() => retry()} style={oopsButton}>Try again</button>
      <a href="/dashboard" style={oopsLink}>Go to my portal</a>
    </Oops>
  )
}
