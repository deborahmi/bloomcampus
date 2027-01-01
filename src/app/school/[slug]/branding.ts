'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { removeLogoFile, saveLogoFile } from '@/lib/photos'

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
  const colour = (k: string) => (/^#[0-9a-f]{6}$/i.test(t(fd, k)) ? t(fd, k) : undefined)
  const idcard = {
    orientation: t(fd, 'orientation') === 'portrait' ? 'portrait' : 'landscape',
    title: t(fd, 'title').slice(0, 40), c1: colour('c1'), c2: colour('c2'),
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
