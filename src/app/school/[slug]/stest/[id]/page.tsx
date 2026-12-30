import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { createAdminClient } from '@/lib/supabase/admin'
import { forStudent, type Question } from '@/lib/cbt'
import { TestRunner } from './runner'

// The test itself. It only opens after "Start test" has started the clock on the server.
export default async function SitTest({ params }: { params: Promise<{ slug: string; id: string }> }) {
  const { slug, id } = await params
  const list = `/school/${slug}/stest`
  const { supabase, school, userId } = await getSchool(slug)
  const { data: me } = await supabase.from('students').select('id, classroom_id').eq('school_id', school.id).eq('user_id', userId).maybeSingle()
  if (!me || !/^[0-9a-f-]{36}$/.test(id)) redirect(list)
  let admin
  try { admin = createAdminClient() } catch { redirect(list) }
  const [{ data: test }, { data: attempt }] = await Promise.all([
    admin.from('cbt_tests').select('id, title, minutes, calculator, questions, status, class_subjects!inner ( classroom_id )').eq('school_id', school.id).eq('id', id).maybeSingle(),
    admin.from('cbt_attempts').select('started_at, finished_at').eq('test_id', id).eq('student_id', me.id).maybeSingle(),
  ])
  const room = (test?.class_subjects as unknown as { classroom_id: string } | undefined)?.classroom_id
  if (!test || test.status !== 'verified' || room !== me.classroom_id || !attempt || attempt.finished_at) redirect(list)
  const endsAt = new Date(attempt.started_at).getTime() + test.minutes * 60000
  return (
    <>
      <h2>Take tests</h2>
      <TestRunner slug={slug} id={test.id} title={test.title} questions={forStudent((test.questions ?? []) as Question[])} endsAt={endsAt} calculator={test.calculator} />
    </>
  )
}
