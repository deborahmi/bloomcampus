'use server'

import { FEATURE_MIN, planAllows } from '@/lib/plan-features'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { STANDARD } from '@/lib/letters'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
function back(slug: string, error?: string, ok?: string): never {
  redirect(`/school/${slug}/docs${error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''}`)
}
const denied = 'Only the school’s management can change letters and documents.'

export async function saveTemplate(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) back(slug, denied)
  const id = t(fd, 'id')
  if (!id && !planAllows(school.plan, FEATURE_MIN.ownDocuments)) back(slug, 'Writing your own documents is part of the Standard plan.')
  const body = String(fd.get('body') ?? '').replace(/\r\n/g, '\n').slice(0, 12000)
  const title = t(fd, 'title').slice(0, 120)
  if (!title) back(slug, 'Give the document a title.')
  if (!body.trim()) back(slug, 'Write the document’s wording.')
  const standard = STANDARD.find((s) => s.key === id)
  const now = new Date().toISOString()
  if (standard) {
    // The school's own wording of a standard document is kept as one row, replaced each time it is saved.
    const { error } = await supabase.from('doc_templates').upsert({ school_id: school.id, key: standard.key, title, audience: standard.audience, body, updated_at: now }, { onConflict: 'school_id,key' })
    back(slug, error ? denied : undefined, 'Template saved.')
  }
  if (id) {
    const { data, error } = await supabase.from('doc_templates').update({ title, body, updated_at: now }).eq('school_id', school.id).eq('id', id).is('key', null).select('id')
    back(slug, error || !data?.length ? denied : undefined, 'Template saved.')
  }
  const { error } = await supabase.from('doc_templates').insert({ school_id: school.id, title, audience: t(fd, 'audience') === 'student' ? 'student' : 'staff', body })
  back(slug, error ? denied : undefined, 'Document created.')
}

// For a standard document this puts the original wording back; for the school's own document it removes it.
export async function removeTemplate(fd: FormData) {
  const slug = t(fd, 'slug')
  const { supabase, school } = await getSchool(slug)
  const id = t(fd, 'id')
  const standard = STANDARD.some((s) => s.key === id)
  const query = supabase.from('doc_templates').delete().eq('school_id', school.id)
  const { data, error } = await (standard ? query.eq('key', id) : query.eq('id', id).is('key', null)).select('id')
  back(slug, error ? denied : undefined, standard ? (data?.length ? 'The original wording is back.' : 'That document already has its original wording.') : 'Document removed.')
}
