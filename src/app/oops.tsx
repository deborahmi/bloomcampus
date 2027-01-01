// One look for every "something is wrong" page, so they all feel like Bloom Campus.
// Styles are written here in full because the crash page cannot rely on the site's stylesheet.
export function Oops({ code, title, text, children }: { code: string; title: string; text: string; children: React.ReactNode }) {
  return (
    <main style={{ minHeight: '70vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' }}>
      <div style={{ maxWidth: 440, width: '100%', textAlign: 'center', background: '#ffffff', color: '#16242c', border: '1px solid #d9e2e7', borderRadius: 18, padding: '34px 26px', boxShadow: '0 10px 30px rgba(10,60,90,.08)' }}>
        <div aria-hidden style={{ fontSize: 44, lineHeight: 1 }}>🌱</div>
        <div style={{ margin: '10px 0 2px', fontSize: 13, fontWeight: 800, letterSpacing: '.14em', color: '#0a78c2' }}>{code}</div>
        <h1 style={{ margin: '0 0 8px', fontSize: 22, fontWeight: 800 }}>{title}</h1>
        <p style={{ margin: '0 0 20px', fontSize: 15, lineHeight: 1.5, color: '#5b6b75' }}>{text}</p>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>{children}</div>
      </div>
    </main>
  )
}

export const oopsButton = { display: 'inline-block', padding: '10px 18px', borderRadius: 10, border: 0, background: 'linear-gradient(135deg,#0a78c2,#12a594)', color: '#ffffff', fontWeight: 700, fontSize: 14, cursor: 'pointer', textDecoration: 'none' } as const
export const oopsLink = { ...oopsButton, background: '#eef4f7', color: '#12313d' } as const
