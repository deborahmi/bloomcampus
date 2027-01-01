import { getSchool } from '@/lib/school'

export default async function DatabaseBackup({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { canAdmin } = await getSchool(slug)
  return (
    <>
      <h2>Database Backup</h2>
      <div className="card">
        <p style={{ margin: 0 }}>Create a full backup of your school’s records.</p>
        <p className="hint" style={{ margin: '6px 0 12px' }}>You get one Excel file with a sheet for each kind of record: classes, subjects, staff, parents, students, terms, scores, report cards, bills, payments, expenses, attendance, timetable and more. The first sheet lists how many rows each has. Keep the file somewhere safe; it contains everything about your students and staff.</p>
        {canAdmin ? <a className="btn" href={`/school/${slug}/bak/download`} download>Back up now</a> : <p>Only the school admin can download a backup.</p>}
        <p className="hint" style={{ margin: '12px 0 0' }}>Passport photos and secret payment keys are not in the file. The backup is for your own records; it cannot be uploaded back in one go.</p>
      </div>
    </>
  )
}
