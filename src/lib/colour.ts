// Picks the text colour that reads best on a background: dark text on a light colour, light text on a dark one.
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  const part = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * part((n >> 16) & 255) + 0.7152 * part((n >> 8) & 255) + 0.0722 * part(n & 255)
}
export function inkOn(hex: string): '#111111' | '#ffffff' {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#ffffff'
  const l = luminance(hex)
  // Whichever of near-black and white gives the stronger contrast with this background.
  return (l + 0.05) / (luminance('#111111') + 0.05) >= 1.05 / (l + 0.05) ? '#111111' : '#ffffff'
}

// The school's full address for maps and printouts: street, city, state, country, without repeating a
// part the street line already mentions.
export function fullAddress(profile: unknown): string {
  const p = (profile ?? {}) as Record<string, unknown>
  const v = (k: string) => (typeof p[k] === 'string' ? (p[k] as string).trim() : '')
  const parts: string[] = []
  for (const piece of [v('loc'), v('city'), v('state'), v('country')]) {
    if (piece && !parts.some((x) => x.toLowerCase().includes(piece.toLowerCase()))) parts.push(piece)
  }
  return parts.join(', ')
}
export const NIGERIAN_STATES = ['Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno', 'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT (Abuja)', 'Gombe', 'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos', 'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto', 'Taraba', 'Yobe', 'Zamfara']

// A school's own colours, two to four of them, in the order the school gave them.
export function schoolColours(profile: unknown): string[] {
  const p = (profile ?? {}) as Record<string, unknown>
  const ok = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)
  return [ok(p.c1) ? p.c1 : '#7a1f3d', ok(p.c2) ? p.c2 : '#f0b429', ...[p.c3, p.c4].filter(ok)]
}
// Equal stripes of every colour, like a school tie or flag.
export function stripes(colours: string[], angle = '90deg'): string {
  const w = 100 / colours.length
  return `linear-gradient(${angle}, ${colours.map((c, i) => `${c} ${i * w}%, ${c} ${(i + 1) * w}%`).join(', ')})`
}
