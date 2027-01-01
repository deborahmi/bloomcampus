import Link from 'next/link'
import { getSchool } from '@/lib/school'
import { FilterSelect } from '@/components/filter-select'
import { TableSearch } from '@/components/table-search'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ who?: string; class?: string }> }
const when = (iso: string) => new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export default async function PortalLogins({ params, searchParams }: Props) {
  const { slug } = await params
  const q = await searchParams
  const { supabase, school, canManage } = await getSchool(slug)
  if (!canManage) return (<><h2>Portal Logins</h2><div className="card">Only the school’s management can see who has signed in.</div></>)
  const staffTab = q.who === 'staff'
  const [{ data: logins }, { data: rooms }, { data: students }, { data: staff }] = await Promise.all([
    supabase.rpc('school_logins', { p_school: school.id }),
    supabase.from('classrooms').select('id, name').eq('school_id', school.id).order('sort_order').order('name'),
    staffTab ? Promise.resolve({ data: [] as { id: string; user_id: string | null; first_name: string; surname: string; classroom_id: string }[] }) : supabase.from('students').select('id, user_id, first_name, surname, classroom_id').eq('school_id', school.id).eq('status', 'active').order('surname').order('first_name').limit(5000),
    staffTab ? supabase.from('staff').select('id, user_id, title, first_name, surname, position').eq('school_id', school.id).eq('status', 'active').order('surname') : Promise.resolve({ data: [] as { id: string; user_id: string | null; title: string | null; first_name: string; surname: string; position: string }[] }),
  ])
  const seen = new Map(((logins ?? []) as { user_id: string; last_login: string; times: number }[]).map((l) => [l.user_id, l]))
  const room = new Map((rooms ?? []).map((r) => [r.id, r.name]))
  const people = staffTab
    ? (staff ?? []).map((s) => ({ id: s.id, user_id: s.user_id, name: `${s.title ? `${s.title}. ` : ''}${s.first_name} ${s.surname}`, group: s.position, room: '' }))
    : (students ?? []).map((s) => ({ id: s.id, user_id: s.user_id, name: `${s.first_name} ${s.surname}`, group: room.get(s.classroom_id) ?? '—', room: s.classroom_id }))
  const inClass = staffTab || !q.class ? people : people.filter((p) => p.room === q.class)
  const did = (list: typeof people) => list.filter((p) => p.user_id && seen.has(p.user_id)).length
  // Those who have signed in come first, most recent at the top.
  const sorted = [...inClass].sort((a, b) => (seen.get(b.user_id ?? '')?.last_login ?? '').localeCompare(seen.get(a.user_id ?? '')?.last_login ?? '') || a.name.localeCompare(b.name))
  const link = (p: Record<string, string>) => `/school/${slug}/logins${Object.keys(p).length ? `?${new URLSearchParams(p)}` : ''}`
  return (
    <>
      <h2>Portal Logins</h2>
      <div className="note">See who has signed in to the portal and who has not yet. Counting started when this page was added, so sign-ins before then are not shown.</div>
      <div className="card">
        <p style={{ margin: 0 }}><b>{did(inClass)}</b> of <b>{inClass.length}</b> have logged in</p>
        <p style={{ margin: '10px 0 0', display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Link href={link({})} className={staffTab ? 'btn g' : 'btn'}>Students / pupils</Link>
          <Link href={link({ who: 'staff' })} className={staffTab ? 'btn' : 'btn g'}>Staff</Link>
        </p>
        <div className="row" style={{ marginTop: 10 }}>
          {staffTab ? null : <FilterSelect name="class" label="Class" options={[['', 'All classes'], ...(rooms ?? []).map((r) => [r.id, r.name] as [string, string])]} />}
          <div><label>Search</label><TableSearch table="logins" /></div>
        </div>
      </div>
      {staffTab ? null : (
        <div className="card">
          <b>Classes</b> <span className="hint">logged in / total</span>
          <p style={{ margin: '8px 0 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link href={link({})} className={q.class ? 'btn g' : 'btn'}>All classes {did(people)}/{people.length}</Link>
            {(rooms ?? []).map((r) => { const list = people.filter((p) => p.room === r.id); return <Link key={r.id} href={link({ class: r.id })} className={q.class === r.id ? 'btn' : 'btn g'}>{r.name} {did(list)}/{list.length}</Link> })}
          </p>
        </div>
      )}
      <div className="card">
        <div className="tw">
          <table id="logins">
            <thead><tr><th>Name</th><th>{staffTab ? 'Position' : 'Class'}</th><th>Last login</th><th>Times</th><th>Status</th></tr></thead>
            <tbody>
              {sorted.map((p) => {
                const l = p.user_id ? seen.get(p.user_id) : undefined
                return (
                  <tr key={p.id} data-r>
                    <td>{p.name}</td>
                    <td>{p.group}</td>
                    <td>{l ? when(l.last_login) : '—'}</td>
                    <td>{l?.times ?? 0}</td>
                    <td>{l ? <span className="ok">Logged in</span> : p.user_id ? 'Not yet' : <span className="hint">No sign-in set up</span>}</td>
                  </tr>
                )
              })}
              {!sorted.length ? <tr><td colSpan={5} className="hint">Nobody to show.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  )
}
