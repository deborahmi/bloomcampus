// The owner's website theme. No database code here, so the rules can be tested on their own.
export type SiteEvent = { id: string; name: string; emoji: string; start: string; end: string; deco: 'fall' | 'rise' | 'none'; syms: string; recolor: boolean; b1: string; b2: string; sb: string; msg: string; banner: boolean; welcome: string; tint: boolean; side: 'solid' | 'gradient'; state: 'on' | 'off' | 'dates' }
export type SiteTheme = { mode: 'all' | 'one'; theme: number; modes: boolean; events: SiteEvent[] }
export const THEME_NAMES = ['Violet & Coral', 'Emerald & Gold', 'Ocean', 'Sunset', 'Slate & Sky']

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : fallback)
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

export function cleanEvent(raw: unknown): SiteEvent {
  const e = (raw ?? {}) as Record<string, unknown>
  return {
    id: /^[a-z0-9-]{1,40}$/.test(String(e.id ?? '')) ? String(e.id) : 'event',
    name: text(e.name, 60) || 'Event', emoji: text(e.emoji, 8), start: isDay(e.start) ? e.start : '', end: isDay(e.end) ? e.end : '',
    deco: e.deco === 'rise' || e.deco === 'none' ? e.deco : 'fall', syms: text(e.syms, 40),
    recolor: e.recolor !== false, b1: colour(e.b1, '#6d4aff'), b2: colour(e.b2, '#ff7a59'), sb: colour(e.sb, ''),
    msg: text(e.msg, 160), banner: e.banner !== false, welcome: text(e.welcome, 160), tint: e.tint === true, side: e.side === 'gradient' ? 'gradient' : 'solid', state: e.state === 'on' || e.state === 'dates' ? e.state : 'off',
  }
}
export function themeOf(raw: unknown): SiteTheme {
  const t = (raw ?? {}) as Record<string, unknown>
  const n = Number(t.theme)
  return { mode: t.mode === 'one' ? 'one' : 'all', theme: Number.isInteger(n) && n >= 0 && n <= 4 ? n : 2, modes: t.modes !== false, events: (Array.isArray(t.events) ? t.events : []).slice(0, 30).map(cleanEvent) }
}

// The event showing today: one switched on by hand wins; otherwise the first whose dates include today.
// An event with no end date lasts for its start day only.
export function activeEvent(t: SiteTheme, today: string): SiteEvent | null {
  return t.events.find((e) => e.state === 'on') ?? t.events.find((e) => e.state === 'dates' && e.start && e.start <= today && (e.end || e.start) >= today) ?? null
}
export function eventStatus(e: SiteEvent, today: string): string {
  if (e.state === 'on') return 'On (turned on by you)'
  if (e.state === 'off') return 'Off'
  if (!e.start) return 'Following its dates, but it has no start date yet'
  return e.start <= today && (e.end || e.start) >= today ? 'On (today is within its dates)' : e.start > today ? `Waiting for ${e.start}` : 'Its dates have passed'
}

// What every visitor's browser is told: the colour rule and today's event, nothing else.
export type PublicTheme = { mode: 'all' | 'one'; theme: number; modes: boolean; event: Omit<SiteEvent, 'id' | 'start' | 'end' | 'state'> | null }
export function publicTheme(raw: unknown, today: string): PublicTheme {
  const t = themeOf(raw)
  const e = activeEvent(t, today)
  return { mode: t.mode, theme: t.theme, modes: t.modes, event: e ? { name: e.name, emoji: e.emoji, deco: e.deco, syms: e.syms, recolor: e.recolor, b1: e.b1, b2: e.b2, sb: e.sb, msg: e.msg, banner: e.banner, welcome: e.welcome, tint: e.tint, side: e.side } : null }
}

// Ready-made events. Dates are month and day; the year is filled in when one is added.
export const PRESETS: { id: string; name: string; emoji: string; b1: string; b2: string; sb: string; msg: string; s: string; e: string }[] = [
  { id: 'xmas', name: 'Christmas', emoji: '🎄', b1: '#c1121f', b2: '#1b7a3a', sb: '#3b0a0f', msg: 'Merry Christmas and a happy holiday season from Bloom Campus!', s: '12-01', e: '12-31' },
  { id: 'newyear', name: 'New Year', emoji: '🎆', b1: '#1d4ed8', b2: '#f5b700', sb: '#0f1b4d', msg: 'Happy New Year! Wishing every school a bright year ahead.', s: '01-01', e: '01-07' },
  { id: 'indep', name: 'Independence Day (Nigeria)', emoji: '🇳🇬', b1: '#008751', b2: '#35b27a', sb: '#05341f', msg: 'Happy Independence Day, Nigeria!', s: '10-01', e: '10-01' },
  { id: 'val', name: "Valentine's Day", emoji: '💝', b1: '#d6336c', b2: '#ff6b81', sb: '#3b1220', msg: "Happy Valentine's Day from Bloom Campus!", s: '02-14', e: '02-14' },
  { id: 'easter', name: 'Easter', emoji: '🐣', b1: '#7c5cff', b2: '#ffb703', sb: '#26194d', msg: 'Happy Easter!', s: '', e: '' },
  { id: 'eid', name: 'Eid', emoji: '🌙', b1: '#0f766e', b2: '#d4a017', sb: '#052e2b', msg: 'Eid Mubarak!', s: '', e: '' },
  { id: 'child', name: "Children's Day", emoji: '🎈', b1: '#ff7a59', b2: '#2ec4b6', sb: '#3a1c14', msg: "Happy Children's Day to all our pupils!", s: '05-27', e: '05-27' },
  { id: 'teach', name: "Teachers' Day", emoji: '🍎', b1: '#1d4ed8', b2: '#f59e0b', sb: '#0f1b4d', msg: "Thank you to every teacher. Happy Teachers' Day!", s: '10-05', e: '10-05' },
  { id: 'back', name: 'Back to school', emoji: '🎒', b1: '#ff9f1c', b2: '#2ec4b6', sb: '#3a2a0a', msg: 'Welcome back to school!', s: '', e: '' },
  { id: 'harvest', name: 'Harvest', emoji: '🍂', b1: '#b45309', b2: '#65a30d', sb: '#3a2107', msg: 'Happy harvest season!', s: '10-15', e: '11-15' },
  { id: 'workers', name: "Workers' Day", emoji: '🛠️', b1: '#b91c1c', b2: '#f59e0b', sb: '#3b0a0a', msg: "Happy Workers' Day!", s: '05-01', e: '05-01' },
  { id: 'custom', name: 'My own event', emoji: '🎉', b1: '#6d4aff', b2: '#ff7a59', sb: '', msg: '', s: '', e: '' },
]
export function fromPreset(id: string, today: string, taken: string[]): SiteEvent | null {
  const p = PRESETS.find((x) => x.id === id)
  if (!p) return null
  // The next time the day comes round: this year, or next year if it has already gone.
  const year = Number(today.slice(0, 4))
  const on = (md: string, y: number) => (md ? `${y}-${md}` : '')
  const y = p.e && on(p.e, year) < today ? year + 1 : year
  let key = p.id
  for (let n = 2; taken.includes(key); n++) key = `${p.id}-${n}`
  return cleanEvent({ id: key, name: p.name, emoji: p.emoji, start: on(p.s, y), end: on(p.e, y), deco: 'fall', syms: p.emoji, recolor: true, b1: p.b1, b2: p.b2, sb: p.sb, msg: p.msg, banner: true, state: 'off' })
}
