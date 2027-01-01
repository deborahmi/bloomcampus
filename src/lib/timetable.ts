// Period times, worked out from a few settings. No database code here, so the sums can be tested on their own.
export type TimetableSettings = { first_period: string; period_minutes: number; friday_minutes: number; long_break_after: number; long_break_minutes: number; short_break_after: number; short_break_minutes: number; closes: string; friday_closes: string; assembly_minutes?: number; friday_break_after?: number }
export type Period = { n: number; start: string; end: string; breakAfter?: { start: string; end: string; label: string } }

export const DEFAULT_TIMES: TimetableSettings = { first_period: '08:00', period_minutes: 40, friday_minutes: 30, long_break_after: 4, long_break_minutes: 30, short_break_after: 9, short_break_minutes: 10, closes: '15:30', friday_closes: '12:00', assembly_minutes: 10, friday_break_after: 3 }
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
const clock = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

// The periods of one weekday (1 = Monday … 5 = Friday). A period is kept only if it ends by closing time.
export function periodsFor(s: TimetableSettings, weekday: number): Period[] {
  const length = weekday === 5 ? s.friday_minutes : s.period_minutes
  const close = mins(weekday === 5 ? s.friday_closes : s.closes)
  const longAfter = weekday === 5 ? s.friday_break_after ?? s.long_break_after : s.long_break_after
  const out: Period[] = []
  let at = mins(s.first_period)
  for (let n = 1; n <= 20 && length > 0; n++) {
    if (at + length > close) break
    const p: Period = { n, start: clock(at), end: clock(at + length) }
    at += length
    const gap = n === longAfter ? { minutes: s.long_break_minutes, label: 'Long break' } : n === s.short_break_after ? { minutes: s.short_break_minutes, label: 'Short break' } : null
    // A break only counts when another period follows it before closing.
    if (gap && gap.minutes > 0 && at + gap.minutes + length <= close) {
      p.breakAfter = { start: clock(at), end: clock(at + gap.minutes), label: gap.label }
      at += gap.minutes
    }
    out.push(p)
  }
  return out
}

// One line describing a day, like the prototype's summary under the settings.
export function describe(s: TimetableSettings, weekday: number): string {
  const p = periodsFor(s, weekday)
  if (!p.length) return 'no periods fit before closing time'
  const breaks = p.filter((x) => x.breakAfter).map((x) => `${x.breakAfter!.label.toLowerCase()} ${x.breakAfter!.start}–${x.breakAfter!.end}`)
  return `${p.length} periods, ${p[0].start}–${p[0].end} up to ${p[p.length - 1].start}–${p[p.length - 1].end}${breaks.length ? `; ${breaks.join(', ')}` : ''}`
}

// Assembly ends as the first period begins. Null when the school has none.
export function assemblyOf(s: TimetableSettings): { start: string; end: string } | null {
  const m = s.assembly_minutes ?? 0
  const end = mins(s.first_period)
  return m > 0 && end - m >= 0 ? { start: clock(end - m), end: clock(end) } : null
}

// Days that share the same periods and breaks sit in one block of the grid (usually Monday to Thursday, then Friday).
export function blocksOf(s: TimetableSettings): { days: number[]; periods: Period[] }[] {
  const out: { days: number[]; periods: Period[]; key: string }[] = []
  for (const d of [1, 2, 3, 4, 5]) {
    const periods = periodsFor(s, d)
    const key = JSON.stringify(periods)
    const last = out[out.length - 1]
    if (last && last.key === key) last.days.push(d)
    else out.push({ days: [d], periods, key })
  }
  return out
}
