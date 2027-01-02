import { landingContent } from '@/lib/landing-data'
import { ToTop } from '@/components/to-top'
import { SiteTheme } from '@/components/site-theme'
import type { Metadata } from 'next'
import './globals.css'

// The browser tab shows the website's current name.
export async function generateMetadata(): Promise<Metadata> {
  const { labels } = await landingContent()
  return { title: labels.siteName, description: 'School management for nursery, primary and secondary schools.' }
}

// Applies the saved colour theme and light or dark mode before the page paints, so there is no flash.
const applyTheme = `try{var d=document.documentElement,t=localStorage.getItem('bc-theme'),m=localStorage.getItem('bc-mode');d.dataset.ct=/^[0-4]$/.test(t)?t:'2';d.dataset.mode=m==='dark'?'dark':'light';var s=JSON.parse(localStorage.getItem('bc-site')||'null');if(s&&s.mode==='one'){d.dataset.ct=String(s.theme);d.dataset.tlock='1';if(s.modes===false){d.dataset.mode='light';d.dataset.mlock='1'}}if(s&&s.event&&s.event.recolor)d.dataset.ev='1'}catch(e){}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body className="antialiased"><SiteTheme />{children}
        <ToTop /></body>
    </html>
  )
}
