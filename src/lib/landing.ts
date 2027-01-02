// The landing page's wording: the original, and the owner's edited copy checked against it.
import original from '@/app/landing-data.json'

export type Landing = typeof original
export const ORIGINAL: Landing = original

const str = (v: unknown, fallback: string, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : fallback)
const soft = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const rows = <T>(v: unknown, fallback: T[], max: number, make: (x: Record<string, unknown>) => T | null): T[] => {
  if (!Array.isArray(v)) return fallback
  const out = v.slice(0, max).map((x) => make((x ?? {}) as Record<string, unknown>)).filter((x): x is T => x !== null)
  return out.length ? out : fallback
}
const card = (x: Record<string, unknown>) => (soft(x.title, 80) ? { icon: soft(x.icon, 8), title: soft(x.title, 80), text: soft(x.text, 400) } : null)
const part = (raw: unknown, key: string) => (((raw ?? {}) as Record<string, unknown>)[key] ?? {}) as Record<string, unknown>

// Whatever was saved is rebuilt piece by piece, so the page always gets every part it needs.
// Plan names and prices are never taken from the saved copy: they are what schools are actually charged.
export function landingOf(raw: unknown): Landing {
  const o = ORIGINAL
  const hero = part(raw, 'hero'), mock = part(hero, 'mock'), features = part(raw, 'features'), roles = part(raw, 'roles'), steps = part(raw, 'steps'), pricing = part(raw, 'pricing'), faq = part(raw, 'faq'), banner = part(raw, 'banner')
  const saved = Array.isArray(pricing.plans) ? (pricing.plans as Record<string, unknown>[]) : []
  return {
    hero: {
      title: str(hero.title, o.hero.title, 120), sub: str(hero.sub, o.hero.sub, 400),
      chips: Array.isArray(hero.chips) ? hero.chips.map((c) => soft(c, 40)).filter(Boolean).slice(0, 8) : o.hero.chips,
      mock: {
        title: str(mock.title, o.hero.mock.title, 80), hint: soft(mock.hint ?? o.hero.mock.hint, 200), ok: soft(mock.ok ?? o.hero.mock.ok, 60),
        rows: Array.isArray(mock.rows) ? (mock.rows as unknown[]).slice(0, 6).map((r) => (Array.isArray(r) ? [soft(r[0], 60), soft(r[1], 30)] : ['', ''])).filter((r) => r[0]) : o.hero.mock.rows,
      },
    },
    features: { title: str(features.title, o.features.title, 120), sub: soft(features.sub ?? o.features.sub, 300), items: rows(features.items, o.features.items, 24, card) },
    roles: { title: str(roles.title, o.roles.title, 120), sub: soft(roles.sub ?? o.roles.sub, 300), items: rows(roles.items, o.roles.items, 12, card) },
    steps: {
      title: str(steps.title, o.steps.title, 120), sub: soft(steps.sub ?? o.steps.sub, 300),
      items: rows(steps.items, o.steps.items, 6, (x) => (soft(x.title, 80) ? { n: '', title: soft(x.title, 80), text: soft(x.text, 300) } : null)).map((s, i) => ({ ...s, n: String(i + 1) })),
    },
    pricing: {
      title: str(pricing.title, o.pricing.title, 120), sub: soft(pricing.sub ?? o.pricing.sub, 300),
      plans: o.pricing.plans.map((p, i) => ({
        ...p, per: str(saved[i]?.per, p.per, 60),
        items: rows(saved[i]?.items, p.items, 50, (x) => (soft(x.text, 160) ? { text: soft(x.text, 160), on: x.on !== false } : null)),
      })),
    },
    faq: { title: str(faq.title, o.faq.title, 120), sub: soft(faq.sub ?? o.faq.sub, 300), items: rows(faq.items, o.faq.items, 20, (x) => (soft(x.q, 200) ? { q: soft(x.q, 200), a: soft(x.a, 800) } : null)) },
    banner: { title: str(banner.title, o.banner.title, 120), text: soft(banner.text ?? o.banner.text, 300) },
    labels: Object.fromEntries(Object.entries(o.labels).map(([k, v]) => [k, str(part(raw, 'labels')[k], v, 40)])) as Landing['labels'],
  } as Landing
}
