import { Suspense } from 'react'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { schoolMenu } from '@/lib/menu'
import { classScope } from '@/lib/class-teacher'
import { SideNav } from '@/components/side-nav'
import { SiteBrand } from '@/components/site-brand'
import { BranchPicker } from '@/components/branch-picker'
import { Busy } from '@/components/busy'
import { ThemePicker } from '@/components/theme-picker'
import { Loader } from '@/components/loader'
import { Bell } from '@/components/bell'
import '../../proto.css'

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> }

export default function SchoolLayout({ children, params }: Props) {
  return (
    <div className="bc bc-page">
      <Suspense fallback={<Loader />}>
        <Shell params={params}>{children}</Shell>
      </Suspense>
    </div>
  )
}

async function Shell({ children, params }: Props) {
  const { slug } = await params
  const { supabase, school, roles, isOwner, userId } = await getSchool(slug)
  // Sister branches this person may open. Row-level security already hides the ones they do not belong to.
  const { data: sisters } = school.group_id ? await supabase.from('schools').select('slug, name, branch_name').eq('group_id', school.group_id).order('created_at') : { data: null }
  const scope = await classScope(slug)
  // In a school with both, a day student still sees nothing about boarding in their own menu.
  let menuMode = school.boarding_mode
  if (menuMode !== 'day' && !isOwner && roles.length > 0 && roles.every((r) => r === 'student')) {
    const { data: me } = await supabase.from('students').select('residence').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
    if (me && me.residence !== 'boarding') menuMode = 'day'
  }
  return (
    <>
      <div className="top">
        <SiteBrand />
        {sisters && sisters.length > 1 ? <BranchPicker current={slug} branches={sisters.map((b) => ({ slug: b.slug, label: b.branch_name ? `${b.branch_name} branch` : b.name }))} /> : null}
        <span className="hint sn">{school.name}</span>
        <div className="tabs">
          <Bell slug={slug} />
          <ThemePicker />
          <Link className="tab on" href={`/school/${slug}`}>{isOwner ? 'School portal' : 'My portal'}</Link>
          <Link className="tab" href={`/s/${slug}`}>Public portfolio</Link>
          {isOwner ? <Link className="tab" href="/owner">Owner portal</Link> : null}
        </div>
      </div>
      <div className="shell">
        <SideNav groups={schoolMenu(slug, roles, isOwner, menuMode, scope.all || scope.rooms.length > 0, isOwner ? undefined : school.plan)} />
        <section className="mp"><Busy>{children}</Busy></section>
      </div>
    </>
  )
}
