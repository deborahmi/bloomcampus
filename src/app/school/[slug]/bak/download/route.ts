import { NextResponse } from 'next/server'
import { getSchool } from '@/lib/school'
import { workbook } from '@/lib/xlsx'

// Every table that holds this school's own records. Secret keys are never part of a backup.
const TABLES: [string, string][] = [
  ['classrooms', 'Classes'], ['subjects', 'Subjects'], ['subject_groups', 'Subject groups'], ['class_subjects', 'Class subjects'],
  ['staff', 'Staff'], ['staff_pay', 'Staff pay'], ['parents', 'Parents'], ['students', 'Students'], ['terms', 'Terms'],
  ['grading_schemes', 'Grading'], ['scores', 'Scores'], ['report_cards', 'Report cards'], ['subject_registrations', 'Subject registrations'], ['student_subjects', 'Student subjects'],
  ['bills', 'Bills'], ['payments', 'Payments'], ['payment_allocations', 'Payment allocations'], ['receipts', 'Receipts'], ['school_bank_accounts', 'Bank accounts'],
  ['expenses', 'Expenses'], ['payroll_runs', 'Payroll'], ['attendance', 'Student attendance'], ['staff_attendance', 'Staff time book'],
  ['timetable_settings', 'Timetable times'], ['timetable_slots', 'Timetable'], ['homework', 'Homework'], ['lesson_notes', 'Lesson notes'],
  ['daily_reports', 'Daily reports'], ['newsletters', 'Newsletters'], ['cbt_tests', 'Online tests'], ['cbt_attempts', 'Test results'],
]

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { supabase, school, canAdmin } = await getSchool(slug)
  if (!canAdmin) return new NextResponse('Only the school admin can download a backup.', { status: 403 })
  const sheets: { name: string; headers: string[]; rows: unknown[][] }[] = []
  const summary: unknown[][] = []
  for (const [table, title] of TABLES) {
    const rows: Record<string, unknown>[] = []
    let failed = false
    // The database hands rows over 1,000 at a time, so keep asking until a short page comes back.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from(table).select('*').eq('school_id', school.id).range(from, from + 999)
      if (error) { failed = true; break }
      rows.push(...((data ?? []) as Record<string, unknown>[]))
      if ((data ?? []).length < 1000) break
    }
    summary.push([title, failed ? 'Could not be read' : rows.length])
    if (failed || !rows.length) continue
    const headers = Object.keys(rows[0]).filter((k) => k !== 'school_id')
    sheets.push({ name: title, headers, rows: rows.map((r) => headers.map((h) => r[h])) })
  }
  const today = new Date().toISOString().slice(0, 10)
  const about = { name: 'About this backup', headers: ['Record', 'Rows'], rows: [['School', school.name], ['Backed up on', today], ...summary] }
  const file = await workbook([about, ...sheets])
  return new NextResponse(new Uint8Array(file), { headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="${slug}-backup-${today}.xlsx"`, 'Cache-Control': 'no-store' } })
}
