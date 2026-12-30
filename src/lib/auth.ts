import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

// Sends anyone who is not a Bloom Campus owner away. The check itself runs in the database.
export async function requireOwner() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')
  const { data: isOwner } = await supabase.rpc('is_platform_owner')
  if (isOwner !== true) redirect('/dashboard')
  return supabase
}
