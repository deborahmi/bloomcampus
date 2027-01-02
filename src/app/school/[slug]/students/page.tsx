import { nextAdmissionNo, numberSeries } from '@/lib/admission-no'
import { photoUrls } from '@/lib/photos'
import { saveStudentPhoto } from '../me'
import { classScope, NOT_CLASS_TEACHER } from '@/lib/class-teacher'
import { ExportLink } from '@/components/export-link'
import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { cap } from '@/lib/plans'
import { Modal } from '@/components/modal'
import { TableSearch } from '@/components/table-search'
import { FilterSelect } from '@/components/filter-select'
import { deleteStudent } from '../actions'
import { Notice } from '../notice'
import { StudentForm, type Prefill } from '../student-form'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; class?: string; status?: string; ok?: string; app?: string }> }

function age(dob: string | null) {
  if (!dob) return '—'
  const d = new Date(dob)
  const now = new Date()
  let years = now.getFullYear() - d.getFullYear()
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) years--
  return `${dob} (${years} yrs)`
}

export default async function Students({ params, searchParams }: Props) {
  const { slug } = await params
  const { error, ok, class: classId, status, app } = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  let query = supabase.from('students').select('id, admission_no, surname, first_name, other_name, gender, date_of_birth, classroom_id, residence, status, address, user_id, photo_path').eq('school_id', school.id).order('surname').order('first_name')
  // A teacher sees only the class they are class teacher of.
  const scope = await classScope(slug)
  if (!scope.all && !scope.rooms.length) return (<><h2>Students &amp; Pupils</h2><div className="card">{NOT_CLASS_TEACHER}</div></>)
  if (!scope.all) query = query.in('classroom_id', scope.rooms)
  if (classId) query = query.eq('classroom_id', classId)
  if (status === 'active' || status === 'inactive') query = query.eq('status', status)
  const [{ data: students }, { data: everyRoom }, { data: parents }, { data: last }] = await Promise.all([
    query,
    supabase.from('classrooms').select('id, name, level, stream').eq('school_id', school.id).order('sort_order').order('name'),
    supabase.from('parents').select('id, name, phone').eq('school_id', school.id).order('name'),
    supabase.from('students').select('admission_no, classroom_id').eq('school_id', school.id).order('created_at', { ascending: false }).limit(300),
  ])
  const rooms = (everyRoom ?? []).filter((r) => scope.all || scope.rooms.includes(r.id))
  const room = new Map(rooms.map((r) => [r.id, r]))
  const pics = await photoUrls((students ?? []).map((s) => s.photo_path))
  // Coming from Admissions: an accepted application, ready to be saved as a student.
  const { data: applied } = canManage && app && /^[0-9a-f-]{36}$/.test(app) ? await supabase.from('applications').select('id, name, wanted, gender, date_of_birth, guardian_name, phone').eq('school_id', school.id).eq('id', app).eq('kind', 'student').eq('status', 'accepted').maybeSingle() : { data: null }
  const names = (applied?.name ?? '').split(/\s+/).filter(Boolean)
  const wanted = (applied?.wanted ?? '').trim().toLowerCase()
  const prefill: Prefill | undefined = applied ? {
    application: applied.id, surname: names.length > 1 ? names[names.length - 1] : '', first_name: names[0] ?? '', other_name: names.slice(1, -1).join(' '),
    gender: applied.gender === 'Male' ? 'Male' : 'Female', date_of_birth: applied.date_of_birth ?? '',
    classroom_id: rooms.find((r) => r.name.trim().toLowerCase() === wanted)?.id ?? '', parent_name: applied.guardian_name ?? '', parent_phone: applied.phone ?? '',
  } : undefined
  const boarding = school.boarding_mode === 'both'
  // The newest student in each section gives that section's next number: secondary has its own run.
  const series = new Map((everyRoom ?? []).map((r) => [r.id, numberSeries(r.level)]))
  const nextBy: Record<string, string> = {}
  for (const row of last ?? []) {
    const k = series.get(row.classroom_id)
    if (k && !(k in nextBy)) nextBy[k] = nextAdmissionNo(row.admission_no)
  }
  return (
    <>
      <h2>Students &amp; Pupils</h2>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      {prefill && applied ? (
        <div className="card">
          <b>Add {applied.name} as a student</b>
          <p className="hint" style={{ margin: '4px 0 8px' }}>From their accepted application{applied.wanted ? ` for ${applied.wanted}` : ''}. Check the names and the class, give an admission number, then save. The name was split for you: the first word as first name and the last as surname.</p>
          <StudentForm slug={slug} rooms={rooms ?? []} parents={parents ?? []} boarding={school.boarding_mode} nextBy={nextBy} prefill={prefill} />
        </div>
      ) : null}
      <div className="card">
        {canManage ? (
          <p>
            <Modal label="+ New student" title="New student" wide>
              <StudentForm slug={slug} rooms={rooms ?? []} parents={parents ?? []} boarding={school.boarding_mode} nextBy={nextBy} />
            </Modal>
          </p>
        ) : null}
        <div className="row">
          <FilterSelect name="class" label="Class" options={[['', 'All classrooms'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />
          <FilterSelect name="status" label="Status" options={[['', 'Active and inactive'], ['active', 'Active'], ['inactive', 'Inactive']]} />
          <div>
            <label>Search</label>
            <TableSearch table="students" />
          </div>
        </div>
        <p className="hint" style={{ margin: '10px 0 0' }}>Total: <b>{students?.length ?? 0}</b> students</p>
      </div>
      <p><ExportLink slug={slug} what="students" query={{ class: classId }} /></p>
      <div className="card">
        <div className="tw">
          <table id="students">
            <thead>
              <tr>
                <th>Passport</th><th>Admission No.</th><th>Surname</th><th>First name</th><th>Other name</th><th>Gender</th><th>Date of birth</th><th>Class</th><th>Level</th><th>Stream</th><th>Status</th>
                {boarding ? <th>Day / boarding</th> : null}
                <th>Address</th><th>Sign-in</th><th></th>
              </tr>
            </thead>
            <tbody>
              {(students ?? []).map((s) => {
                const r = room.get(s.classroom_id)
                return (
                  <tr key={s.id} data-r>
                    <td>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- a short-lived private link */}
                        {pics.get(s.photo_path ?? '') ? <img src={pics.get(s.photo_path ?? '')} alt={`Passport photo of ${s.first_name} ${s.surname}`} width={40} height={40} loading="lazy" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8 }} /> : <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: 8, border: '1px dashed var(--ln)', display: 'inline-grid', placeItems: 'center' }}>👤</span>}
                        <Modal label={s.photo_path ? 'Change' : 'Add'} title={`Passport photo: ${s.first_name} ${s.surname}`} className="lnk">
                          <form action={saveStudentPhoto}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={s.id} />
                            <input type="hidden" name="view" value={classId ?? ''} />
                            <label htmlFor={`ph-${s.id}`}>Passport photo</label>
                            <input id={`ph-${s.id}`} name="photo" type="file" accept="image/jpeg,image/png,image/webp" required />
                            <p className="hint" style={{ margin: '4px 0 0' }}>JPG, PNG or WebP, up to 2 MB. On a phone you can take the picture with the camera.</p>
                            <p style={{ margin: '12px 0 0' }}><button className="btn">Save photo</button></p>
                          </form>
                        </Modal>
                      </div>
                    </td>
                    <td>{s.admission_no}</td>
                    <td>{s.surname}</td>
                    <td>{s.first_name}</td>
                    <td>{s.other_name ?? '—'}</td>
                    <td>{s.gender}</td>
                    <td>{age(s.date_of_birth)}</td>
                    <td>{r?.name ?? '—'}</td>
                    <td>{r ? cap(r.level) : '—'}</td>
                    <td>{r?.stream ?? '—'}</td>
                    <td>{cap(s.status)}</td>
                    {boarding ? <td>{cap(s.residence)}</td> : null}
                    <td>{s.address ?? '—'}</td>
                    <td>{s.user_id ? <span className="ok">Yes</span> : 'No'}</td>
                    <td>
                      {canManage ? (
                        <>
                          <Link href={`/school/${slug}/students/${s.id}`}>Edit</Link>
                          {' · '}
                          <form action={deleteStudent}>
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={s.id} />
                            <button className="lnk" aria-label={`Remove ${s.first_name} ${s.surname}`}>✕</button>
                          </form>
                        </>
                      ) : null}
                    </td>
                  </tr>
                )
              })}
              {!students?.length ? <tr><td colSpan={boarding ? 15 : 14} className="hint">No students yet.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
