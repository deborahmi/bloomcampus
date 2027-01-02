'use server'

import { prefsOf } from '@/lib/admissions'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { getSchool } from '@/lib/school'
import { removeLogoFile, saveGalleryFile, saveLogoFile } from '@/lib/photos'
import { GALLERY_LIMIT, galleryOf } from '@/lib/logo'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, page: string, error?: string, ok?: string): never {
  const join = page.includes('?') ? '&' : '?'
  redirect(`/school/${slug}/${page}${error ? `${join}error=${encodeURIComponent(error)}` : ok ? `${join}ok=${encodeURIComponent(ok)}` : ''}`)
}
const adminOnly = 'Only the school admin can change this.'

// Changes some keys of the school's profile and leaves every other key as it was.
async function patchProfile(slug: string, change: (old: Record<string, unknown>) => Record<string, unknown>) {
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) return { error: adminOnly, old: {} as Record<string, unknown> }
  const { data: row } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const old = (row?.profile ?? {}) as Record<string, unknown>
  const { data, error } = await supabase.from('schools').update({ profile: change(old) }).eq('id', school.id).select('id')
  return { error: error || !data?.length ? adminOnly : undefined, old }
}

export async function saveLogo(fd: FormData) {
  const slug = t(fd, 'slug')
  const { school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, 'profile', adminOnly)
  const file = fd.get('logo')
  if (!(file instanceof File) || !file.size) back(slug, 'profile', 'Choose the logo picture first.')
  let saved: { path?: string; error?: string }
  try { saved = await saveLogoFile(file, school.id) } catch { saved = { error: 'The logo cannot be saved yet: the server is missing its secret key.' } }
  if (saved.error) back(slug, 'profile', saved.error)
  const { error, old } = await patchProfile(slug, (p) => ({ ...p, logo: saved.path }))
  if (!error && typeof old.logo === 'string' && old.logo.startsWith(`${school.id}/`)) await removeLogoFile(old.logo)
  back(slug, 'profile', error, 'Logo saved. It now shows on your public page and ID cards.')
}

export async function removeLogo(fd: FormData) {
  const slug = t(fd, 'slug')
  const { school } = await getSchool(slug)
  const { error, old } = await patchProfile(slug, (p) => { const next = { ...p }; delete next.logo; return next })
  if (!error && typeof old.logo === 'string' && old.logo.startsWith(`${school.id}/`)) await removeLogoFile(old.logo)
  back(slug, 'profile', error, 'Logo removed.')
}

export async function saveIdCard(fd: FormData) {
  const slug = t(fd, 'slug')
  const page = `idc?${new URLSearchParams({ ...(t(fd, 'class') ? { class: t(fd, 'class') } : {}), ...(t(fd, 'student') ? { student: t(fd, 'student') } : {}) })}`
  const idcard = {
    orientation: t(fd, 'orientation') === 'portrait' ? 'portrait' : 'landscape',
    title: t(fd, 'title').slice(0, 40),
    logo: fd.get('logo') === 'on', gender: fd.get('gender') === 'on', parent: fd.get('parent') === 'on', address: fd.get('address') === 'on',
    signer: t(fd, 'signer').slice(0, 40), note: t(fd, 'note').slice(0, 160),
  }
  const { error } = await patchProfile(slug, (p) => ({ ...p, idcard }))
  back(slug, page, error, 'ID card design saved.')
}

export async function resetIdCard(fd: FormData) {
  const slug = t(fd, 'slug')
  const { error } = await patchProfile(slug, (p) => { const next = { ...p }; delete next.idcard; return next })
  back(slug, 'idc', error, 'ID card design put back to the standard one.')
}

// ---------- admissions and preferences (kept in the school's profile) ----------
export async function setAdmissions(fd: FormData) {
  const slug = t(fd, 'slug')
  const { error } = await patchProfile(slug, (p) => ({ ...p, admS: fd.get('admS') === 'on', admF: fd.get('admF') === 'on' }))
  back(slug, 'adm', error, 'Saved. Your public page now shows what is open.')
}

export async function addPosition(fd: FormData) {
  const slug = t(fd, 'slug')
  const name = t(fd, 'position').slice(0, 60)
  if (!name) back(slug, 'adm', 'Type the position.')
  const { error } = await patchProfile(slug, (p) => {
    const list = Array.isArray(p.positions) ? (p.positions as unknown[]).filter((x): x is string => typeof x === 'string') : []
    return { ...p, positions: list.some((x) => x.toLowerCase() === name.toLowerCase()) ? list : [...list, name].slice(0, 40) }
  })
  back(slug, 'adm', error)
}

export async function removePosition(fd: FormData) {
  const slug = t(fd, 'slug')
  const name = t(fd, 'position')
  const { error } = await patchProfile(slug, (p) => ({ ...p, positions: (Array.isArray(p.positions) ? (p.positions as unknown[]) : []).filter((x) => x !== name) }))
  back(slug, 'adm', error)
}

export async function decideApplication(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, userId } = await getSchool(slug)
  const status = t(fd, 'status')
  if (!['accepted', 'declined', 'pending'].includes(status)) back(slug, 'adm', 'Choose Accept or Decline.')
  if (status === 'accepted') {
    const { data: row } = await supabase.from('schools').select('profile').eq('id', school.id).single()
    const prefs = prefsOf(row?.profile)
    if (prefs.noAcceptAfter && prefs.admDeadline && new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' }) > prefs.admDeadline) back(slug, 'adm', `The deadline (${prefs.admDeadline}) has passed, and your Preference stops applicants being accepted after it. Change the deadline or that switch to accept this one.`)
  }
  const { data, error } = await supabase.from('applications').update({ status, decided_by: userId }).eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'adm', error || !data?.length ? 'Only the school’s management can decide applications.' : undefined)
}

export async function deleteApplication(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const { data, error } = await supabase.from('applications').delete().eq('school_id', school.id).eq('id', t(fd, 'id')).select('id')
  back(slug, 'adm', error || !data?.length ? 'Only the school’s management can remove applications.' : undefined)
}

export async function savePrefs(fd: FormData) {
  const slug = t(fd, 'slug')
  const deadline = t(fd, 'admDeadline')
  const prefs = { admDeadline: /^\d{4}-\d{2}-\d{2}$/.test(deadline) ? deadline : '', closeAfter: fd.get('closeAfter') === 'on', noAcceptAfter: fd.get('noAcceptAfter') === 'on', remindDefaulters: fd.get('remindDefaulters') === 'on', studentsSeeReports: fd.get('studentsSeeReports') === 'on' }
  const { error } = await patchProfile(slug, (p) => ({ ...p, prefs }))
  back(slug, 'pref', error, 'Preferences saved.')
}

// ---------- pictures of the school for the public page ----------
export async function addGalleryPictures(fd: FormData): Promise<{ ok?: string; error?: string }> {
  const slug = t(fd, 'slug')
  const { school, canAdmin } = await getSchool(slug)
  if (!canAdmin) return { error: adminOnly }
  const files = fd.getAll('pictures').filter((f): f is File => f instanceof File && f.size > 0)
  if (!files.length) return { error: 'Choose at least one picture.' }
  const { supabase } = await getSchool(slug)
  const { data: row } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const have = galleryOf(row?.profile).length
  if (have + files.length > GALLERY_LIMIT) return { error: `You can show up to ${GALLERY_LIMIT} pictures. You have ${have}; remove some first, or choose fewer.` }
  const added: string[] = []
  for (const [i, file] of files.entries()) {
    let saved: { path?: string; error?: string }
    try { saved = await saveGalleryFile(file, school.id, i) } catch { saved = { error: 'Pictures cannot be saved yet: the server is missing its secret key.' } }
    if (saved.error) { for (const p of added) await removeLogoFile(p); return { error: saved.error } }
    added.push(saved.path!)
  }
  const { error } = await patchProfile(slug, (p) => ({ ...p, gallery: [...(Array.isArray(p.gallery) ? (p.gallery as unknown[]).filter((x): x is string => typeof x === 'string') : []), ...added].slice(0, GALLERY_LIMIT) }))
  if (error) { for (const p of added) await removeLogoFile(p); return { error } }
  revalidatePath(`/school/${slug}/profile`)
  return { ok: `${added.length} picture${added.length === 1 ? '' : 's'} added to your public page.` }
}

export async function removeGalleryPicture(fd: FormData) {
  const slug = t(fd, 'slug')
  const path = t(fd, 'path')
  const { school } = await getSchool(slug)
  if (!path.startsWith(`${school.id}/g-`)) back(slug, 'profile', 'That picture was not found.')
  const { error } = await patchProfile(slug, (p) => ({ ...p, gallery: (Array.isArray(p.gallery) ? (p.gallery as unknown[]) : []).filter((x) => x !== path) }))
  if (!error) await removeLogoFile(path)
  back(slug, 'profile', error, 'Picture removed.')
}

// ---------- receipt design ----------
export async function saveReceiptDesign(fd: FormData) {
  const slug = t(fd, 'slug')
  const receipt = {
    style: t(fd, 'style') === 'classic' ? 'classic' : 'modern',
    title: t(fd, 'title').slice(0, 80), address: t(fd, 'address').slice(0, 160), footer: t(fd, 'footer').slice(0, 120), signer: t(fd, 'signer').slice(0, 60),
    logo: fd.get('logo') === 'on', stamp: fd.get('stamp') === 'on',
  }
  const { error } = await patchProfile(slug, (p) => ({ ...p, receipt }))
  back(slug, 'rbrand', error, 'Receipt design saved. Every receipt now uses it.')
}

export async function resetReceiptDesign(fd: FormData) {
  const slug = t(fd, 'slug')
  const { error } = await patchProfile(slug, (p) => { const next = { ...p }; delete next.receipt; return next })
  back(slug, 'rbrand', error, 'Receipt design put back to the standard one.')
}
