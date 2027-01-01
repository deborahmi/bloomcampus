'use client'
import { Oops, oopsButton, oopsLink } from './oops'

// The last safety net: shown when the whole site fails to start. It must draw its own page.
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, background: '#f5f8fa' }}>
        <Oops code="SOMETHING WENT WRONG" title="Bloom Campus didn’t load" text="Please check your internet connection and try again. Your records are safe.">
          <button type="button" onClick={() => retry()} style={oopsButton}>Try again</button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a full reload is wanted after a crash */}
          <a href="/" style={oopsLink}>Bloom Campus home</a>
        </Oops>
      </body>
    </html>
  )
}
