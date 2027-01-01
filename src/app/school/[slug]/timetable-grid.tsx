import { Fragment } from 'react'
import { DAYS, assemblyOf, blocksOf, type TimetableSettings } from '@/lib/timetable'

const shade = { background: 'var(--bg)' }

// The weekly grid, laid out the way schools draw it: one row per day, one column per period,
// with assembly and the breaks as tall columns running down the days. Friday gets its own row of times.
export function TimetableGrid({ settings, cell }: { settings: TimetableSettings; cell: (weekday: number, period: number) => React.ReactNode }) {
  const blocks = blocksOf(settings).filter((b) => b.periods.length)
  const assembly = assemblyOf(settings)
  if (!blocks.length) return <p className="hint">No periods fit between the first period and closing time. Check the period times.</p>
  return (
    <div className="tw ttg">
      {blocks.map((b, bi) => (
        <table key={b.days[0]} style={{ minWidth: 150 + b.periods.length * 92 }}>
          <colgroup>
            <col className="ttd" />
            {assembly ? <col className="ttn" /> : null}
            {b.periods.map((p) => <Fragment key={p.n}><col />{p.breakAfter ? <col className="ttn" /> : null}</Fragment>)}
          </colgroup>
          <thead>
            <tr>
              <th>{bi === 0 ? 'Days / Time' : 'Time'}</th>
              {assembly ? <th className="hint">{assembly.start}<br />{assembly.end}</th> : null}
              {b.periods.map((p) => (
                <Fragment key={p.n}>
                  <th>Period {p.n}<br /><span className="hint">{p.start}–{p.end}</span></th>
                  {p.breakAfter ? <th className="hint">{p.breakAfter.start}<br />{p.breakAfter.end}</th> : null}
                </Fragment>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.days.map((d, row) => (
              <tr key={d}>
                <th>{DAYS[d - 1]}</th>
                {assembly && row === 0 ? <td rowSpan={b.days.length} className="ttv" style={shade}><span>Assembly</span></td> : null}
                {b.periods.map((p) => (
                  <Fragment key={p.n}>
                    <td className="ttc">{cell(d, p.n)}</td>
                    {p.breakAfter && row === 0 ? <td rowSpan={b.days.length} className="ttv" style={shade}><span>{b.days.length > 1 ? (p.breakAfter.label === 'Long break' ? 'Break time' : 'Short break') : 'Break'}</span></td> : null}
                  </Fragment>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  )
}
