// The pictures under a lesson note. Pressing one opens it full size in a new tab.
export function NotePictures({ urls }: { urls: string[] }) {
  if (!urls.length) return null
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, marginTop: 12 }}>
      {urls.map((u, i) => (
        <a key={u} href={u} target="_blank" rel="noreferrer" aria-label={`Open picture ${i + 1} full size`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a private picture behind a one-hour link */}
          <img src={u} alt={`Picture ${i + 1}`} style={{ width: '100%', borderRadius: 10, display: 'block' }} />
        </a>
      ))}
    </div>
  )
}
