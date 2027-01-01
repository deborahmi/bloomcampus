import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

const BUCKET = 'photos'
export const PHOTO_LIMIT = 2 * 1024 * 1024

// Works out what kind of picture a file really is from its first bytes, whatever its name says.
export function pictureKind(bytes: Uint8Array): 'jpeg' | 'png' | 'webp' | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png'
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'webp'
  return null
}

// Stores a passport photo in the private bucket and returns where it was put.
// `folder` is "<school id>/staff" or "<school id>/students"; `id` is the person's own record.
export async function savePhoto(file: File, folder: string, id: string): Promise<{ path?: string; error?: string }> {
  if (file.size > PHOTO_LIMIT) return { error: 'The photo is larger than 2 MB. Choose a smaller picture.' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = pictureKind(bytes)
  if (!kind) return { error: 'The photo must be a JPG, PNG or WebP picture.' }
  const path = `${folder}/${id}.${kind === 'jpeg' ? 'jpg' : kind}`
  const { error } = await createAdminClient().storage.from(BUCKET).upload(path, bytes, { upsert: true, contentType: `image/${kind}`, cacheControl: '300' })
  return error ? { error: 'The photo could not be saved. Please try again.' } : { path }
}

// A link that shows the photo for the next hour. The bucket is private, so there is no permanent address.
export async function photoUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null
  try {
    const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrl(path, 3600)
    return data?.signedUrl ?? null
  } catch {
    return null
  }
}

// Links for many photos at once (a class list, for example), each good for the next hour.
export async function photoUrls(paths: (string | null | undefined)[]): Promise<Map<string, string>> {
  const wanted = [...new Set(paths.filter((p): p is string => !!p))]
  const out = new Map<string, string>()
  if (!wanted.length) return out
  try {
    const { data } = await createAdminClient().storage.from(BUCKET).createSignedUrls(wanted, 3600)
    for (const item of data ?? []) if (item.path && item.signedUrl) out.set(item.path, item.signedUrl)
  } catch { /* the list still shows, without pictures */ }
  return out
}

// Stores a school's logo in the public logos bucket. Each upload gets a new name, so the new logo shows
// at once everywhere instead of an old copy the browser kept.
export async function saveLogoFile(file: File, schoolId: string): Promise<{ path?: string; error?: string }> {
  if (file.size > PHOTO_LIMIT) return { error: 'The logo is larger than 2 MB. Choose a smaller picture.' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = pictureKind(bytes)
  if (!kind) return { error: 'The logo must be a JPG, PNG or WebP picture.' }
  const path = `${schoolId}/logo-${Date.now()}.${kind === 'jpeg' ? 'jpg' : kind}`
  const { error } = await createAdminClient().storage.from('logos').upload(path, bytes, { contentType: `image/${kind}`, cacheControl: '31536000' })
  return error ? { error: 'The logo could not be saved. Please try again.' } : { path }
}
export async function removeLogoFile(path: string) {
  try { await createAdminClient().storage.from('logos').remove([path]) } catch { /* an unused file left behind does no harm */ }
}

// Stores one picture for a school's public page. The browser has already shrunk it to a JPEG.
export async function saveGalleryFile(file: File, schoolId: string, n: number): Promise<{ path?: string; error?: string }> {
  if (file.size > PHOTO_LIMIT) return { error: 'One of the pictures is still larger than 2 MB after shrinking. Try a different picture.' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (pictureKind(bytes) !== 'jpeg') return { error: 'One of the files is not a picture this page can use.' }
  const path = `${schoolId}/g-${Date.now()}-${n}.jpg`
  const { error } = await createAdminClient().storage.from('logos').upload(path, bytes, { contentType: 'image/jpeg', cacheControl: '31536000' })
  return error ? { error: 'A picture could not be saved. Please try again.' } : { path }
}

// Pictures attached to a lesson note. They go in the private bucket: only people the page has already
// allowed to read the note are given links to them.
export const NOTE_PICTURES = 6
export const notePicturePath = (schoolId: string, path: unknown): path is string => typeof path === 'string' && new RegExp(`^${schoolId}/notes/[0-9a-f-]{36}-\\d+-\\d+\\.(jpg|png|webp)$`).test(path)
export async function saveNotePicture(file: File, schoolId: string, noteId: string, n: number): Promise<{ path?: string; error?: string }> {
  if (file.size > PHOTO_LIMIT) return { error: 'One of the pictures is larger than 2 MB. Choose a smaller picture.' }
  const bytes = new Uint8Array(await file.arrayBuffer())
  const kind = pictureKind(bytes)
  if (!kind) return { error: 'The pictures must be JPG, PNG or WebP.' }
  const path = `${schoolId}/notes/${noteId}-${Date.now()}-${n}.${kind === 'jpeg' ? 'jpg' : kind}`
  const { error } = await createAdminClient().storage.from(BUCKET).upload(path, bytes, { contentType: `image/${kind}`, cacheControl: '3600' })
  return error ? { error: 'A picture could not be saved. Please try again.' } : { path }
}
export async function removePhotoFiles(paths: string[]) {
  if (!paths.length) return
  try { await createAdminClient().storage.from(BUCKET).remove(paths) } catch { /* an unused file left behind does no harm */ }
}
