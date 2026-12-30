// The prototype's "Export to Excel" button. It downloads the list on screen as a real .xlsx file.
export function ExportLink({ slug, what, query }: { slug: string; what: string; query?: Record<string, string | undefined> }) {
  const params = new URLSearchParams({ what })
  for (const [k, v] of Object.entries(query ?? {})) if (v) params.set(k, v)
  return <a className="btn g" href={`/school/${slug}/export?${params}`} download>⬇ Export to Excel</a>
}
