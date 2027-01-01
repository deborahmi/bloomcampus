'use server'

import { createClient } from '@/lib/supabase/server'

export type BellItem = { id: string; title: string; body: string; go: string | null; at: string; read: boolean }

// The latest notifications this person may see, for one school or (with no school) for the platform owner.
// The database decides what they may see.
export async function myNotifications(slug: string | null): Promise<BellItem[]> {
  const supabase = await createClient()
  let query = supabase.from('notifications').select('id, title, body, go, created_at').order('created_at', { ascending: false }).limit(30)
  if (slug) {
    const { data: school } = await supabase.from('schools').select('id').eq('slug', slug).maybeSingle()
    if (!school) return []
    query = query.eq('school_id', school.id)
  } else query = query.is('school_id', null)
  const { data } = await query
  if (!data?.length) return []
  const { data: reads } = await supabase.from('notification_reads').select('notification_id').in('notification_id', data.map((n) => n.id))
  const seen = new Set((reads ?? []).map((r) => r.notification_id))
  return data.map((n) => ({ id: n.id, title: n.title, body: n.body, go: n.go, at: n.created_at, read: seen.has(n.id) }))
}

export async function markNotificationsRead(ids: string[]) {
  const list = ids.filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 30)
  if (!list.length) return
  const supabase = await createClient()
  await supabase.from('notification_reads').upsert(list.map((notification_id) => ({ notification_id })), { onConflict: 'notification_id,user_id', ignoreDuplicates: true })
}
