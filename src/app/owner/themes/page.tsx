import { requireOwner } from '@/lib/auth'
import { PRESETS, THEME_NAMES, activeEvent, eventStatus, themeOf } from '@/lib/site-theme'
import { addEvent, saveEvent, saveThemeRule } from '../actions'

export default async function WebsiteTheme({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  const q = await searchParams
  const supabase = await requireOwner()
  const { data } = await supabase.from('platform_settings').select('theme').maybeSingle()
  const t = themeOf(data?.theme)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })
  const live = activeEvent(t, today)
  return (
    <>
      <h2>Website Theme</h2>
      {q.error ? <p role="alert" className="card no">{q.error}</p> : null}
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">Decide whether people can choose their own colours, or the whole website uses one theme. This applies to the landing page and every portal. Schools keep their own colours on their public page, receipts and ID cards.</div>
      <form action={saveThemeRule} className="card">
        <div className="row">
          <div>
            <label htmlFor="th-m">Colour rule</label>
            <select id="th-m" name="mode" defaultValue={t.mode}>
              <option value="all">All colour themes: everyone can choose</option>
              <option value="one">One theme only for the whole website</option>
            </select>
          </div>
          <div>
            <label htmlFor="th-t">The one theme (used when the rule is “one theme only”)</label>
            <select id="th-t" name="theme" defaultValue={t.theme}>{THEME_NAMES.map((n, i) => <option key={n} value={i}>{n}</option>)}</select>
          </div>
          <div>
            <label htmlFor="th-d">Light and dark mode (with one theme only)</label>
            <select id="th-d" name="modes" defaultValue={t.modes ? 'both' : 'light'}>
              <option value="both">People can still switch to dark mode</option>
              <option value="light">Light mode only</option>
            </select>
          </div>
        </div>
        <p className="hint">{t.mode === 'one' ? `The whole website now uses ${THEME_NAMES[t.theme]}${t.modes ? ', in light or dark mode' : ', in light mode only'}.` : 'Everyone can use all five colour themes and light or dark mode.'}</p>
        <button className="btn g">Save colour rule</button>
      </form>
      <h3 style={{ margin: '18px 0 6px' }}>Event themes</h3>
      <div className="note">Add the special days you want to celebrate. Each event can change the colours, show a greeting and make symbols fall or rise across the website. Turn one on yourself, or let it follow its dates. {live ? <b>Showing now: {live.emoji} {live.name}.</b> : 'No event is showing now.'}</div>
      {t.events.map((e) => (
        <form key={e.id} action={saveEvent} className="card">
          <input type="hidden" name="id" value={e.id} />
          <div className="row">
            <div><label htmlFor={`en-${e.id}`}>Event name</label><input id={`en-${e.id}`} name="name" type="text" maxLength={60} defaultValue={e.name} required /></div>
            <div><label htmlFor={`ee-${e.id}`}>Emoji</label><input id={`ee-${e.id}`} name="emoji" type="text" maxLength={8} defaultValue={e.emoji} /></div>
            <div><label htmlFor={`es-${e.id}`}>Starts</label><input id={`es-${e.id}`} name="start" type="date" defaultValue={e.start} /></div>
            <div><label htmlFor={`ed-${e.id}`}>Ends (leave empty for one day)</label><input id={`ed-${e.id}`} name="end" type="date" defaultValue={e.end} /></div>
          </div>
          <div className="row">
            <div>
              <label htmlFor={`ec-${e.id}`}>Decoration</label>
              <select id={`ec-${e.id}`} name="deco" defaultValue={e.deco}><option value="fall">Falling symbols</option><option value="rise">Rising symbols</option><option value="none">None</option></select>
            </div>
            <div><label htmlFor={`ey-${e.id}`}>Symbols</label><input id={`ey-${e.id}`} name="syms" type="text" maxLength={40} defaultValue={e.syms} placeholder="🎄⭐🎁" /></div>
          </div>
          <label className="chk"><input type="checkbox" name="recolor" defaultChecked={e.recolor} /> Change the website colours for this event</label>
          <div className="row">
            <div><label htmlFor={`e1-${e.id}`}>Main colour (buttons)</label><input id={`e1-${e.id}`} name="b1" type="color" defaultValue={e.b1} style={{ height: 42, padding: 4 }} /></div>
            <div><label htmlFor={`e2-${e.id}`}>Second colour (accents)</label><input id={`e2-${e.id}`} name="b2" type="color" defaultValue={e.b2} style={{ height: 42, padding: 4 }} /></div>
            <div><label htmlFor={`e3-${e.id}`}>Sidebar colour</label><input id={`e3-${e.id}`} name="sb" type="color" defaultValue={e.sb || '#1c1c28'} style={{ height: 42, padding: 4 }} /></div>
            <div style={{ alignSelf: 'end' }}><span style={{ display: 'inline-block', padding: '9px 16px', borderRadius: 10, color: '#fff', fontWeight: 700, background: `linear-gradient(135deg,${e.b1},${e.b2})`, textShadow: '0 1px 2px rgba(0,0,0,.45)' }}>{e.emoji} Button</span></div>
          </div>
          <label htmlFor={`eg-${e.id}`}>Greeting message</label>
          <input id={`eg-${e.id}`} name="msg" type="text" maxLength={160} defaultValue={e.msg} />
          <label className="chk"><input type="checkbox" name="banner" defaultChecked={e.banner} /> Show the greeting across the top of every page</label>
          <label htmlFor={`ew-${e.id}`}>Welcome message after login (optional)</label>
          <input id={`ew-${e.id}`} name="welcome" type="text" maxLength={160} defaultValue={e.welcome} placeholder="Merry Christmas, {name}!" />
          <p className="hint" style={{ margin: '2px 0 8px' }}>Use {'{name}'} for the person’s first name. It shows once on their portal home each time they open the site.</p>
          <div className="row">
            <div>
              <label htmlFor={`et-${e.id}`}>Sidebar style</label>
              <select id={`et-${e.id}`} name="side" defaultValue={e.side}><option value="solid">One colour</option><option value="gradient">Fading into the main colour</option></select>
            </div>
            <div style={{ alignSelf: 'end' }}><label className="chk" style={{ margin: 0 }}><input type="checkbox" name="tint" defaultChecked={e.tint} /> Tint the page background with the main colour</label></div>
          </div>
          <p style={{ margin: '10px 0' }}>Status: <b>{eventStatus(e, today)}</b></p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn" name="step" value="save">Save</button>
            <button className="btn g" name="step" value="on">Save and turn on</button>
            <button className="btn g" name="step" value="off">Save and turn off</button>
            <button className="btn g" name="step" value="dates">Save and use the dates</button>
            <button className="btn g" name="step" value="delete" formNoValidate>Delete event</button>
          </div>
        </form>
      ))}
      <div className="card">
        <b>Add an event</b>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
          {PRESETS.map((p) => (
            <form key={p.id} action={addEvent}><input type="hidden" name="preset" value={p.id} /><button className="btn g">{p.id === 'custom' ? 'Add your own event' : `Add ${p.name}`}</button></form>
          ))}
        </div>
        <p className="hint">Easter, Eid and Back to school move from year to year, so they are added without dates: set the dates yourself.</p>
      </div>
    </>
  )
}
