import { ToTop } from '@/components/to-top'
import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'Bloom Campus',
  description: 'School management for nursery, primary and secondary schools.',
}

// Applies the saved colour theme and light or dark mode before the page paints, so there is no flash.
const applyTheme = `try{var d=document.documentElement,t=localStorage.getItem('bc-theme'),m=localStorage.getItem('bc-mode');d.dataset.ct=/^[0-4]$/.test(t)?t:'2';d.dataset.mode=m==='dark'?'dark':'light'}catch(e){}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: applyTheme }} />
      </head>
      <body className="antialiased">{children}
        <ToTop /></body>
    </html>
  )
}
