import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getSchool } from '@/lib/school'
import { Notice } from '../../notice'
import { StudentForm, type StudentRow } from '../../student-form'

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ error?: string }> }

export default async function EditStudent({ params, searchParams }: Props) {
  const { slug, id } = await params
  const { error } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  const [{ data: student }, { data: rooms }, { data: parents }] = await Promise.all([
    supabase.from('students').select('id, admission_no, surname, first_name, other_name, gender, date_of_birth, classroom_id, parent_id, residence, status, address, user_id').eq('school_id', school.id).eq('id', id).maybeSingle(),
    supabase.from('classrooms').select('id, name, level, stream').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('parents').select('id, name, phone').eq('school_id', school.id).order('name'),
  ])
  if (!student || !canManage) redirect(`/school/${slug}/students`)
  return (
    <>
      <h2>Edit student</h2>
      <p><Link href={`/school/${slug}/students`}>← All students</Link></p>
      <Notice error={error} />
      <div className="card">
        <StudentForm slug={slug} rooms={rooms ?? []} parents={parents ?? []} boarding={school.boarding_mode !== 'day'} student={student as StudentRow} />
      </div>
    </>
  )
}
