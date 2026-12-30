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
  const { data: school } = await supabase
    .from('schools')
    .select('id, name, slug, plan, status, levels, boarding_mode, group_id, branch_name')
    .eq('slug', slug)
    .maybeSingle()
  if (!school) redirect('/dashboard')
  const [{ data: mine }, { data: owner }] = await Promise.all([
    supabase.from('memberships').select('role').eq('school_id', school.id).eq('user_id', auth.claims.sub).eq('status', 'active'),
    supabase.rpc('is_platform_owner'),
  ])
  const roles = (mine ?? []).map((m) => m.role as string)
  const isOwner = owner === true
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
