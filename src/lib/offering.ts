import type { SupabaseClient } from '@supabase/supabase-js'

// Which students take which subject in a class.
// In a class that does not register subjects, everyone takes everything. In a class that does, a student
// whose registration has been verified takes only what they registered; until then they are still
// counted in every subject, so nobody disappears from the Scores screen in the middle of a term.
export async function classOffering(supabase: SupabaseClient, schoolId: string, classroomId: string): Promise<(studentId: string, classSubjectId: string) => boolean> {
  const { data: room } = await supabase.from('classrooms').select('subject_choice').eq('school_id', schoolId).eq('id', classroomId).maybeSingle()
  if (!room?.subject_choice) return () => true
  const { data: regs } = await supabase.from('subject_registrations').select('student_id').eq('school_id', schoolId).eq('classroom_id', classroomId).eq('status', 'verified')
  const verified = new Set((regs ?? []).map((r) => r.student_id as string))
  if (!verified.size) return () => true
  const { data: picks } = await supabase.from('student_subjects').select('student_id, class_subject_id').eq('school_id', schoolId).in('student_id', [...verified])
  const taken = new Set((picks ?? []).map((p) => `${p.student_id}:${p.class_subject_id}`))
  return (studentId, classSubjectId) => !verified.has(studentId) || taken.has(`${studentId}:${classSubjectId}`)
}
