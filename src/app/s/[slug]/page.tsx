import { logoUrl } from '@/lib/logo'
import { Suspense } from 'react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { LoginButton } from '@/components/login'
import { Brand } from '@/components/brand'
import { Loader } from '@/components/loader'
import '../../proto.css'

type Props = { params: Promise<{ slug: string }> }
const LEVEL: Record<string, string> = { nursery: 'Nursery School', primary: 'Primary School', secondary: 'Secondary School' }
const MODE: Record<string, string> = { day: 'Day school', boarding: 'Boarding school', both: 'Day and boarding' }

export default function PublicSchool({ params }: Props) {
  return (
    <div className="bc bc-page">
      <Suspense fallback={<Loader />}>
        <Site params={params} />
      </Suspense>
    </div>
  )
}

async function Site({ params }: Props) {
  const { slug } = await params
  const supabase = await createClient()
  const { data: school } = await supabase.from('schools').select('name, slug, levels, boarding_mode, profile, group_id, branch_name').eq('slug', slug).maybeSingle()
  if (!school) notFound()
  const { data: sisters } = school.group_id ? await supabase.from('schools').select('slug, name, branch_name').eq('group_id', school.group_id).neq('slug', slug).order('created_at') : { data: null }
  const p = (school.profile ?? {}) as Record<string, string | boolean | undefined>
  const v = (k: string) => (typeof p[k] === 'string' ? (p[k] as string).trim() : '')
  const values = v('val').split(',').map((x) => x.trim()).filter(Boolean)
  const dates = [['Applications open', v('d1')], ['Applications close', v('d2')], ['Entrance examination', v('ex')], ['Staff interviews', v('iv')]].filter(([, d]) => d)
  const loc = v('loc')
  const q = encodeURIComponent(loc)
  const style = { '--brand': v('c1') || '#7a1f3d', '--brand2': v('c2') || '#f0b429', '--on': '#fff' } as React.CSSProperties
  const levels = (school.levels as string[]).map((l) => LEVEL[l] ?? l)
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 14px', position: 'sticky', top: 0, zIndex: 5, background: 'var(--sf)' }}>
        <Link href="/" className="top" style={{ position: 'static', padding: 0, border: 0, background: 'none' }} aria-label="Bloom Campus home page"><Brand /></Link>
        <LoginButton label="🔐 Login" className="btn" school={{ name: school.name, slug: school.slug }} />
      </div>
      <main className="site" style={style}>
        <div className="hero">
          {logoUrl(school.profile) ? (
            // eslint-disable-next-line @next/next/no-img-element -- served from the school's own storage
            <img className="lg" src={logoUrl(school.profile)!} alt={`${school.name} logo`} style={{ objectFit: 'contain', background: '#fff', padding: 4 }} />
          ) : <div className="lg" aria-hidden="true">{school.name.charAt(0).toUpperCase()}</div>}
          <h1>{school.name}</h1>
          {v('tag') ? <p>{v('tag')}</p> : null}
          <div>
            {levels.map((l) => <span key={l} className="lv">{l}</span>)}
            <span className="lv">{MODE[school.boarding_mode] ?? 'Day school'}</span>
          </div>
        </div>
        {school.boarding_mode !== 'day' ? (
          <div className="sec">
            <h3>Day and boarding</h3>
            <div className="box">
              <b>{school.boarding_mode === 'both' ? 'Day students and boarders' : 'Boarding school'}</b>
              <br />
              {v('boardTxt') || (school.boarding_mode === 'both' ? 'We welcome day students and boarders.' : 'We are a boarding school.')}
            </div>
          </div>
        ) : null}
        {v('mis') || v('vis') ? (
          <div className="sec">
            <h3>About us</h3>
            <div className="two">
              {v('mis') ? <div className="box"><b>Our mission</b><br />{v('mis')}</div> : null}
              {v('vis') ? <div className="box"><b>Our vision</b><br />{v('vis')}</div> : null}
            </div>
          </div>
        ) : null}
        {values.length ? (
          <div className="sec">
            <h3>Core values</h3>
            {values.map((x) => <span key={x} className="chip">{x}</span>)}
          </div>
        ) : null}
        <div className="sec">
          <h3>Admissions</h3>
          <div className="two">
            <div className={`ad ${p.admS === true ? 'o' : ''}`}>
              <b>Student admission</b> <span className="hint">· {p.admS === true ? 'Open now' : 'Closed'}</span>
              <p className="hint" style={{ margin: '6px 0' }}>Apply for a place in {levels.map((l) => l.replace(' School', '')).join(', ')}.</p>
              <button className="sb" disabled>{p.admS === true ? 'Online application opens soon' : 'Not accepting'}</button>
            </div>
            <div className={`ad ${p.admF === true ? 'o' : ''}`}>
              <b>Staff recruitment</b> <span className="hint">· {p.admF === true ? 'Open now' : 'Closed'}</span>
              <p className="hint" style={{ margin: '6px 0' }}>Join our team of educators and staff.</p>
              <button className="sb" disabled>{p.admF === true ? 'Online application opens soon' : 'Not accepting'}</button>
            </div>
          </div>
        </div>
        {loc || dates.length || v('phone') || v('email') ? (
          <div className="sec">
            <h3>Visit us and admission dates</h3>
            <div className="two">
              {loc || v('phone') || v('email') ? (
                <div className="box">
                  <b>📍 Location</b>
                  {loc ? <><br />{loc}</> : null}
                  {v('phone') ? <><br />{v('phone')}</> : null}
                  {v('email') ? <><br />{v('email')}</> : null}
                </div>
              ) : null}
              {dates.length ? (
                <div className="box">
                  <b>🗓 Admission dates</b>
                  {dates.map(([name, d]) => <span key={name}><br />{name}: {d}</span>)}
                </div>
              ) : null}
            </div>
            {loc ? (
              <>
                <div style={{ position: 'relative', height: 270, borderRadius: 12, overflow: 'hidden', border: '1px solid var(--ln)', marginTop: 12, background: '#eaf0f2' }}>
                  <iframe title="Map showing where the school is" loading="lazy" referrerPolicy="no-referrer-when-downgrade" src={`https://www.google.com/maps?q=${q}&output=embed`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
                </div>
                <p style={{ margin: '10px 0 0' }}>
                  <a className="sb" href={`https://www.google.com/maps/search/?api=1&query=${q}`} target="_blank" rel="noopener">📍 Open in Google Maps</a>{' '}
                  <a className="sb" href={`https://www.google.com/maps/dir/?api=1&destination=${q}`} target="_blank" rel="noopener">Get directions</a>
                </p>
              </>
            ) : null}
          </div>
        ) : null}
        {sisters?.length ? (
          <div className="sec">
            <h3>Our other branches</h3>
            {sisters.map((b) => <Link key={b.slug} href={`/s/${b.slug}`} className="chip" style={{ textDecoration: 'none' }}>{b.branch_name ?? b.name}</Link>)}
          </div>
        ) : null}
        <div className="ft">Powered by <b>Bloom Campus</b></div>
      </main>
    </>
  )
}
