import 'server-only'
import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

const MANAGEMENT = ['admin', 'principal', 'vice_principal', 'head_teacher']

// Loads the school for the signed-in person. Row-level security hides schools they do not belong to.
export const getSchool = cache(async (slug: string) => {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getClaims()
  if (!auth?.claims) redirect('/login')
  // One round trip: the school, this person's roles in it, and whether they are the Bloom Campus owner.
  const { data: found } = await supabase.rpc('school_context', { p_slug: slug })
  const context = found as { school: unknown; roles: string[]; owner: boolean } | null
  const school = context?.school
  if (!school) redirect('/dashboard')
  const roles = context.roles ?? []
  const isOwner = context.owner === true
  return {
    supabase,
    school: school as { id: string; name: string; slug: string; plan: string; status: string; levels: string[]; boarding_mode: string; group_id: string | null; branch_name: string | null },
    roles,
    isOwner,
    canManage: isOwner || roles.some((r) => MANAGEMENT.includes(r)),
    canAdmin: isOwner || roles.includes('admin'),
    canFinance: isOwner || roles.includes('admin') || roles.includes('accountant'),
    userId: auth.claims.sub as string,
    email: (auth.claims.email as string | undefined) ?? '',
  }
})
