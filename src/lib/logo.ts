// A school's logo is kept in public storage, and its place is written in the school's profile as "logo".
export function logoUrl(profile: unknown): string | null {
  const path = (profile as { logo?: unknown } | null)?.logo
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  return typeof path === 'string' && /^[0-9a-f-]{36}\/logo-\d+\.(jpg|png|webp)$/.test(path) && base ? `${base}/storage/v1/object/public/logos/${path}` : null
}

// How a school has set up its ID cards. The colours are always the school's own, from School Profile. Anything not chosen yet falls back to these.
export type CardDesign = { orientation: 'landscape' | 'portrait'; title: string; c1: string; c2: string; colours: string[]; logo: boolean; gender: boolean; parent: boolean; address: boolean; signer: string; note: string }
export function cardDesign(profile: unknown): CardDesign {
  const p = (profile ?? {}) as Record<string, unknown>
  const d = (p.idcard ?? {}) as Record<string, unknown>
  const text = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback)
  const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback)
  const on = (v: unknown) => v !== false
  return {
    orientation: d.orientation === 'portrait' ? 'portrait' : 'landscape',
    title: text(d.title, 'STUDENT IDENTITY CARD'),
    c1: colour(p.c1, '#7a1f3d'), c2: colour(p.c2, '#f0b429'),
    colours: [colour(p.c1, '#7a1f3d'), colour(p.c2, '#f0b429'), ...[p.c3, p.c4].filter((v): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v))],
    logo: on(d.logo), gender: on(d.gender), parent: on(d.parent), address: on(d.address),
    signer: text(d.signer, 'Principal / Head teacher'),
    note: text(d.note, 'This card is the property of the school. If found, please return it to the address above.'),
  }
}

// Pictures of the school for its public page, kept in the same public storage as the logo.
export const GALLERY_LIMIT = 12
const GALLERY_PATH = /^[0-9a-f-]{36}\/g-\d+-\d+\.jpg$/
export function galleryOf(profile: unknown): { path: string; url: string }[] {
  const list = (profile as { gallery?: unknown } | null)?.gallery
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!Array.isArray(list) || !base) return []
  return list.filter((p): p is string => typeof p === 'string' && GALLERY_PATH.test(p)).slice(0, GALLERY_LIMIT).map((path) => ({ path, url: `${base}/storage/v1/object/public/logos/${path}` }))
}

// How a school has set up its receipts. The colour is always the school's own, from School Profile. Anything not chosen yet falls back to these.
export type ReceiptDesign = { accent: string; style: 'modern' | 'classic'; title: string; address: string; footer: string; signer: string; logo: boolean; stamp: boolean }
export function receiptDesign(profile: unknown): ReceiptDesign {
  const p = (profile ?? {}) as Record<string, unknown>
  const d = (p.receipt ?? {}) as Record<string, unknown>
  const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
  const colour = (v: unknown, fallback: string) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : fallback)
  return { accent: colour(p.c1, '#7a1f3d'), style: d.style === 'classic' ? 'classic' : 'modern', title: text(d.title), address: text(d.address), footer: text(d.footer, 'Thank you for your payment.'), signer: text(d.signer), logo: d.logo !== false, stamp: d.stamp !== false }
}
