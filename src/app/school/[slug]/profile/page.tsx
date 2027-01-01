import { ColourCount } from './colour-count'
import { fullAddress, NIGERIAN_STATES } from '@/lib/colour'
import { getSchool } from '@/lib/school'
import { siteOrigin } from '@/lib/origin'
import { CopyLink } from '@/components/copy-link'
import { saveProfile } from '../actions'
import { removeGalleryPicture, removeLogo, saveLogo } from '../branding'
import { GALLERY_LIMIT, galleryOf, logoUrl } from '@/lib/logo'
import { GalleryUpload } from './gallery-upload'
import { Notice } from '../notice'

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ error?: string; ok?: string }> }

export default async function Profile({ params, searchParams }: Props) {
  const { slug } = await params
  const { error, ok } = await searchParams
  const { supabase, school, canAdmin } = await getSchool(slug)
  const origin = await siteOrigin()
  const { data } = await supabase.from('schools').select('profile').eq('id', school.id).single()
  const p = (data?.profile ?? {}) as Record<string, string | boolean | undefined>
  const v = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '')
  const boarding = school.boarding_mode !== 'day'
  const logo = logoUrl(data?.profile)
  const pictures = galleryOf(data?.profile)
  return (
    <>
      <h2>Edit School Profile</h2>
      <Notice error={error} />
      {ok ? <p role="status" className="card ok">{ok}</p> : null}
      <div className="card">
        <b>Your public portfolio</b>
        <p className="hint" style={{ margin: '4px 0 8px' }}>Every school gets this page automatically. What you save here shows on it.</p>
        <div className="lk"><CopyLink url={`${origin}/s/${slug}`} /></div>
      </div>
      <div className="card">
        <b>School logo</b>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- served from the school's own storage */}
          {logo ? <img src={logo} alt={`${school.name} logo`} style={{ width: 88, height: 88, objectFit: 'contain', borderRadius: 12, border: '1px solid var(--ln)', background: '#fff' }} /> : <div aria-hidden="true" style={{ width: 88, height: 88, borderRadius: 12, border: '1px dashed var(--ln)', display: 'grid', placeItems: 'center', fontSize: 30, fontWeight: 800 }}>{school.name.charAt(0).toUpperCase()}</div>}
          {canAdmin ? (
            <div style={{ flex: 1, minWidth: 220 }}>
              <form action={saveLogo}>
                <input type="hidden" name="slug" value={slug} />
                <label htmlFor="lg-f">{logo ? 'Change the logo' : 'Add your logo'}</label>
                <input id="lg-f" name="logo" type="file" accept="image/jpeg,image/png,image/webp" required />
                <p className="hint" style={{ margin: '4px 0 8px' }}>JPG, PNG or WebP, up to 2 MB. A square picture looks best. It shows on your public page and on ID cards.</p>
                <button className="btn">Save logo</button>
              </form>
              {logo ? <form action={removeLogo} style={{ marginTop: 8 }}><input type="hidden" name="slug" value={slug} /><button className="lnk">Remove the logo</button></form> : null}
            </div>
          ) : <p className="hint">Only the school admin can change the logo.</p>}
        </div>
      </div>
      <div className="card">
        <b>Pictures of the school</b>
        <p className="hint" style={{ margin: '4px 0 8px' }}>These show in a “Gallery” on your public page. {pictures.length} of {GALLERY_LIMIT} used.</p>
        {pictures.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))', gap: 10, marginBottom: 12 }}>
            {pictures.map((g, i) => (
              <div key={g.path}>
                {/* eslint-disable-next-line @next/next/no-img-element -- served from the school's own storage */}
                <img src={g.url} alt={`School picture ${i + 1}`} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 10, border: '1px solid var(--ln)' }} />
                {canAdmin ? <form action={removeGalleryPicture}><input type="hidden" name="slug" value={slug} /><input type="hidden" name="path" value={g.path} /><button className="lnk" aria-label={`Remove school picture ${i + 1}`}>✕ Remove</button></form> : null}
              </div>
            ))}
          </div>
        ) : null}
        {canAdmin ? <GalleryUpload slug={slug} room={GALLERY_LIMIT - pictures.length} /> : <p className="hint">Only the school admin can add pictures.</p>}
      </div>
      <form action={saveProfile}>
        <fieldset disabled={!canAdmin} style={{ border: 0, padding: 0, margin: 0 }}>
          <input type="hidden" name="slug" value={slug} />
          <div className="card">
            <b>School</b>
            <div className="row">
              <div><label htmlFor="p1">School name</label><input id="p1" name="name" type="text" defaultValue={school.name} required /></div>
              <div><label htmlFor="p2">Motto</label><input id="p2" name="tag" type="text" defaultValue={v('tag')} /></div>
            </div>
            <div className="row">
              <div><label htmlFor="p3">Main colour</label><input id="p3" name="c1" type="color" defaultValue={v('c1') || '#7a1f3d'} /></div>
              <div><label htmlFor="p4">Second colour</label><input id="p4" name="c2" type="color" defaultValue={v('c2') || '#f0b429'} /></div>
            </div>
            <ColourCount start={v('c4') ? 4 : v('c3') ? 3 : 2} c3={v('c3') || '#ffffff'} c4={v('c4') || '#111111'} />
            <label htmlFor="p0">Day or boarding</label>
            <select id="p0" name="boarding_mode" defaultValue={school.boarding_mode}>
              <option value="day">Day school only</option>
              <option value="boarding">Boarding school only</option>
              <option value="both">Day and boarding</option>
            </select>
            <p className="hint" style={{ margin: '4px 0 0' }}>A day school sees nothing about boarding anywhere: no hostels, no boarders’ fees, no exeat. A boarding school treats every student as a boarder. Choose “Day and boarding” to have both. Changing to day only or boarding only also changes every student to match.</p>
            {boarding ? (
              <>
                <label htmlFor="p5">Day and boarding (shown first on the portfolio)</label>
                <textarea id="p5" name="boardTxt" defaultValue={v('boardTxt')} />
              </>
            ) : null}
          </div>
          <div className="card">
            <b>About us</b>
            <label htmlFor="p6">Our mission</label>
            <textarea id="p6" name="mis" defaultValue={v('mis')} />
            <label htmlFor="p7">Our vision</label>
            <textarea id="p7" name="vis" defaultValue={v('vis')} />
            <label htmlFor="p8">Core values (separate with commas)</label>
            <input id="p8" name="val" type="text" defaultValue={v('val')} />
          </div>
          <div className="card">
            <b>Contact and location</b>
            <div className="row">
              <div><label htmlFor="p9c">Country</label><input id="p9c" name="country" type="text" defaultValue={v('country') || 'Nigeria'} autoComplete="country-name" /></div>
              <div>
                <label htmlFor="p9s">State</label>
                <input id="p9s" name="state" type="text" list="p9s-list" defaultValue={v('state')} autoComplete="address-level1" />
                <datalist id="p9s-list">{NIGERIAN_STATES.map((s) => <option key={s} value={s} />)}</datalist>
              </div>
            </div>
            <div className="row">
              <div><label htmlFor="p9t">City or town</label><input id="p9t" name="city" type="text" defaultValue={v('city')} autoComplete="address-level2" /></div>
              <div><label htmlFor="p9">Street address</label><input id="p9" name="loc" type="text" defaultValue={v('loc')} placeholder="Ikoyi Road, Adiatu Area" autoComplete="street-address" /></div>
            </div>
            <p className="hint" style={{ margin: '4px 0 0' }}>{fullAddress(p) ? <>The map on your public page looks for: <b>{fullAddress(p)}</b>. <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress(p))}`} target="_blank" rel="noopener">Check it on Google Maps</a></> : 'Fill these in so the map and “Get directions” on your public page can find the school.'}</p>
            <div className="row">
              <div><label htmlFor="p10">Phone</label><input id="p10" name="phone" type="tel" defaultValue={v('phone')} /></div>
              <div><label htmlFor="p11">Email</label><input id="p11" name="email" type="email" defaultValue={v('email')} /></div>
            </div>
          </div>
          <div className="card">
            <b>Admissions</b>
            <label className="chk"><input type="checkbox" name="admS" defaultChecked={p.admS === true} /> Student admission is open</label>
            <label className="chk"><input type="checkbox" name="admF" defaultChecked={p.admF === true} /> Staff recruitment is open</label>
            <div className="row">
              <div><label htmlFor="p12">Applications open</label><input id="p12" name="d1" type="date" defaultValue={v('d1')} /></div>
              <div><label htmlFor="p13">Applications close</label><input id="p13" name="d2" type="date" defaultValue={v('d2')} /></div>
              <div><label htmlFor="p14">Entrance examination</label><input id="p14" name="ex" type="date" defaultValue={v('ex')} /></div>
              <div><label htmlFor="p15">Staff interviews</label><input id="p15" name="iv" type="date" defaultValue={v('iv')} /></div>
            </div>
          </div>
          {canAdmin ? <p><button className="btn">Save profile</button></p> : <p className="hint">Only the school admin can change the profile.</p>}
        </fieldset>
      </form>
    </>
  )
}
