'use server'

import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'

const t = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()
const toCode = (v: string) => v.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
function back(slug: string, error?: string, ok?: string): never {
  redirect(`/school/${slug}/branches${error ? `?error=${encodeURIComponent(error)}` : ok ? `?ok=${encodeURIComponent(ok)}` : ''}`)
}

// Adds a branch: a new school of its own in the same group, run by the same school admin.
// It stays locked ("pending") until Bloom Campus approves it.
export async function addBranch(fd: FormData) {
  const slug = t(fd, 'slug')
  const { school, canAdmin } = await getSchool(slug)
  if (!canAdmin) back(slug, 'Only the school admin can add a branch.')
  const branch = t(fd, 'branch_name')
  const thisBranch = t(fd, 'this_branch')
  if (!branch) back(slug, 'Enter a name for the new branch, such as the area it is in.')
  if (!school.group_id && !thisBranch) back(slug, 'Enter a name for this branch too, so the two can be told apart.')
  const levels = fd.getAll('levels').map(String).filter((l) => ['nursery', 'primary', 'secondary'].includes(l))
  const mode = ['day', 'boarding', 'both'].includes(t(fd, 'boarding_mode')) ? t(fd, 'boarding_mode') : 'day'
  if (!levels.length) back(slug, 'Tick at least one level the new branch teaches.')
  let admin
  try {
    admin = createAdminClient()
  } catch {
    back(slug, 'Branches cannot be added yet: the server is missing its secret key.')
  }

  // The group is made the first time a school adds a branch, and keeps the school's original name.
  let groupId = school.group_id
  let groupName = ''
  if (groupId) {
    const { data: group } = await admin.from('school_groups').select('name').eq('id', groupId).single()
    groupName = group?.name ?? school.name
    const { data: clash } = await admin.from('schools').select('id').eq('group_id', groupId).ilike('branch_name', branch).maybeSingle()
    if (clash) back(slug, 'This school already has a branch with that name.')
  } else {
    if (thisBranch.toLowerCase() === branch.toLowerCase()) back(slug, 'The two branches need different names.')
    const { data: group, error } = await admin.from('school_groups').insert({ name: school.name }).select('id').single()
    if (error || !group) back(slug, 'The branch could not be added. Please try again.')
    groupId = group.id
    groupName = school.name
  }

  let code = toCode(`${groupName} ${branch}`)
  const { data: taken } = await admin.from('schools').select('id').eq('slug', code).maybeSingle()
  if (taken) code = `${code}-${Math.random().toString(36).slice(2, 6)}`
  const { data: made, error: makeError } = await admin
    .from('schools')
    .insert({ name: `${groupName}, ${branch}`, slug: code, status: 'pending', plan: school.plan, levels, boarding_mode: mode, group_id: groupId, branch_name: branch })
    .select('id')
    .single()
  if (makeError || !made) {
    if (!school.group_id) await admin.from('school_groups').delete().eq('id', groupId)
    back(slug, 'The branch could not be added. Please try again.')
  }
  const undo = async (message: string): Promise<never> => {
    await admin.from('schools').delete().eq('id', made.id)
    if (!school.group_id) await admin.from('school_groups').delete().eq('id', groupId)
    back(slug, message)
  }

  // The school admins of this branch run the new one too, with the same sign-in.
  const { data: admins } = await admin.from('memberships').select('user_id').eq('school_id', school.id).eq('role', 'admin').eq('status', 'active')
  const ids = (admins ?? []).map((a) => a.user_id)
  if (!ids.length) await undo('This school has no school admin to run the new branch. Ask Bloom Campus for help.')
  const m = await admin.from('memberships').insert(ids.map((user_id) => ({ school_id: made.id, user_id, role: 'admin' })))
  if (m.error) await undo('The branch could not be added. Please try again.')
  const { data: people } = await admin.from('staff').select('user_id, title, surname, first_name, phone, email, address, position').eq('school_id', school.id).in('user_id', ids)
  if (people?.length) await admin.from('staff').insert(people.map((p) => ({ ...p, school_id: made.id, kind: 'admin', section: 'all' })))

  if (fd.get('copy') === 'on') {
    const [{ data: rooms }, { data: subjects }, { data: taught }] = await Promise.all([
      admin.from('classrooms').select('id, name, level, stream, sort_order').eq('school_id', school.id),
      admin.from('subjects').select('id, name, status').eq('school_id', school.id),
      admin.from('class_subjects').select('classroom_id, subject_id').eq('school_id', school.id),
    ])
    const keep = (rooms ?? []).filter((r) => levels.includes(r.level))
    const newRooms = keep.length ? (await admin.from('classrooms').insert(keep.map((r) => ({ school_id: made.id, name: r.name, level: r.level, stream: r.stream, sort_order: r.sort_order }))).select('id, name')).data ?? [] : []
    const newSubjects = subjects?.length ? (await admin.from('subjects').insert(subjects.map((x) => ({ school_id: made.id, name: x.name, status: x.status }))).select('id, name')).data ?? [] : []
    const roomId = new Map(keep.map((r) => [r.id, newRooms.find((n) => n.name === r.name)?.id]))
    const subjectId = new Map((subjects ?? []).map((x) => [x.id, newSubjects.find((n) => n.name === x.name)?.id]))
    const links = (taught ?? []).map((x) => ({ school_id: made.id, classroom_id: roomId.get(x.classroom_id), subject_id: subjectId.get(x.subject_id) })).filter((x) => x.classroom_id && x.subject_id)
    if (links.length) await admin.from('class_subjects').insert(links)
  }

  if (!school.group_id) await admin.from('schools').update({ group_id: groupId, branch_name: thisBranch, name: `${groupName}, ${thisBranch}` }).eq('id', school.id)
  back(slug, undefined, `${branch} branch has been sent to Bloom Campus for approval. It opens as soon as it is approved.`)
}
