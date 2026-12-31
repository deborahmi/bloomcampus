import 'server-only'
import { cache } from 'react'
import { getSchool } from '@/lib/school'

// Which classes a person may open on the class-teacher pages: report cards, the student register,
// the student list, student subjects and their verification.
// Management and non-teaching staff see every class. A teacher sees only the class (or classes) where
// they are the class teacher or 2nd class teacher; a teacher who is nobody's class teacher sees none.
export const classScope = cache(async (slug: string): Promise<{ all: boolean; rooms: string[] }> => {
  const { supabase, school, canManage, roles, userId } = await getSchool(slug)
  if (canManage || roles.some((r) => r !== 'teacher' && r !== 'student')) return { all: true, rooms: [] }
  if (!roles.includes('teacher')) return { all: false, rooms: [] }
  const { data: me } = await supabase.from('staff').select('id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me) return { all: false, rooms: [] }
  const { data } = await supabase.from('classrooms').select('id').eq('school_id', school.id).or(`class_teacher_id.eq.${me.id},second_teacher_id.eq.${me.id}`)
  return { all: false, rooms: (data ?? []).map((r) => r.id as string) }
})
export const inScope = (scope: { all: boolean; rooms: string[] }, roomId: string | null | undefined) => scope.all || (!!roomId && scope.rooms.includes(roomId))
export const NOT_CLASS_TEACHER = 'This page is for class teachers. You have not been made the class teacher of any class; the school admin does that under Academics, then Classrooms.'
