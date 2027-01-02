// What a Bloom Campus QR code says: which kind of person, and their record. Nothing private is in it,
// and it only does anything when scanned by a signed-in member of staff of the same school.
export type QrKind = 'student' | 'staff'
export const qrText = (kind: QrKind, id: string) => `BC1:${kind === 'student' ? 'S' : 'T'}:${id}`
export function parseQr(text: string): { kind: QrKind; id: string } | null {
  const m = /^BC1:([ST]):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(text.trim())
  return m ? { kind: m[1].toUpperCase() === 'S' ? 'student' : 'staff', id: m[2].toLowerCase() } : null
}
