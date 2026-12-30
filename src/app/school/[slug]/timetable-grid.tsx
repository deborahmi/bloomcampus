import { DAYS, periodsFor, type TimetableSettings } from '@/lib/timetable'

// The weekly grid: one row per period, one column per weekday, with the breaks shown where they fall.
export function TimetableGrid({ settings, cell }: { settings: TimetableSettings; cell: (weekday: number, period: number) => React.ReactNode }) {
  const days = [1, 2, 3, 4, 5].map((d) => periodsFor(settings, d))
  const rows = Math.max(0, ...days.map((d) => d.length))
  if (!rows) return <p className="hint">No periods fit between the first period and closing time. Check the period times.</p>
  return (
    <div className="tw">
      <table>
        <thead>
          <tr>
            <th>Period</th>
            {DAYS.map((name, i) => (
              <th key={name}>{name}<br /><span className="hint">{i === 4 ? settings.friday_minutes : settings.period_minutes} min · to {(i === 4 ? settings.friday_closes : settings.closes).slice(0, 5)}</span></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, r) => r + 1).flatMap((n) => {
            const anyBreak = days.some((d) => d[n - 1]?.breakAfter)
            return [
              <tr key={n}>
                <th>Period {n}</th>
                {days.map((d, i) => {
                  const p = d[n - 1]
                  return <td key={i} style={{ whiteSpace: 'normal', minWidth: 120, verticalAlign: 'top' }}>{p ? <><span className="hint">{p.start}–{p.end}</span><br />{cell(i + 1, n)}</> : <span className="hint">—</span>}</td>
                })}
              </tr>,
              anyBreak ? (
                <tr key={`b${n}`}>
                  <th className="hint">Break</th>
                  {days.map((d, i) => {
                    const b = d[n - 1]?.breakAfter
                    return <td key={i} className="hint" style={{ background: 'var(--bg)' }}>{b ? `${b.label} ${b.start}–${b.end}` : ''}</td>
                  })}
                </tr>
              ) : null,
            ]
          })}
        </tbody>
      </table>
    </div>
  )
}
