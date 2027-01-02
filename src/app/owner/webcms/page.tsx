import Link from 'next/link'
import { requireOwner } from '@/lib/auth'
import { landingOf } from '@/lib/landing'
import { ratesOf } from '@/lib/rates'
import { saveContent } from '../actions'

type Col = { key: string; label: string; width?: number; area?: boolean; tick?: boolean }

// A list people can edit in place: change a row, give it a new order number, tick Remove, or fill an empty row to add one.
function Rows({ list, cols, rows, spare = 2 }: { list: string; cols: Col[]; rows: Record<string, string | boolean>[]; spare?: number }) {
  const all = [...rows, ...Array.from({ length: spare }, () => ({}) as Record<string, string | boolean>)]
  return (
    <div className="tw">
      <table>
        <thead><tr><th style={{ width: 64 }}>Order</th>{cols.map((c) => <th key={c.key} style={c.width ? { width: c.width } : undefined}>{c.label}</th>)}<th style={{ width: 70 }}>Remove</th></tr></thead>
        <tbody>
          {all.map((r, i) => {
            const fresh = i >= rows.length
            return (
              <tr key={i}>
                <td><input name={`${list}.${i}.pos`} type="number" defaultValue={fresh ? '' : i + 1} aria-label={`Order of row ${i + 1}`} style={{ padding: 6 }} /></td>
                {cols.map((c) => (
                  <td key={c.key}>
                    {c.tick ? <input type="checkbox" name={`${list}.${i}.${c.key}`} defaultChecked={fresh ? true : r[c.key] !== false} aria-label={`${c.label}, row ${i + 1}`} />
                      : c.area ? <textarea name={`${list}.${i}.${c.key}`} rows={2} defaultValue={String(r[c.key] ?? '')} aria-label={`${c.label}, row ${i + 1}`} placeholder={fresh ? 'New…' : ''} />
                        : <input name={`${list}.${i}.${c.key}`} type="text" defaultValue={String(r[c.key] ?? '')} aria-label={`${c.label}, row ${i + 1}`} placeholder={fresh ? 'New…' : ''} style={{ padding: 6 }} />}
                  </td>
                ))}
                <td>{fresh ? null : <input type="checkbox" name={`${list}.${i}.del`} aria-label={`Remove row ${i + 1}`} />}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
const CARD: Col[] = [{ key: 'icon', label: 'Emoji', width: 80 }, { key: 'title', label: 'Title', width: 240 }, { key: 'text', label: 'Text', area: true }]

function Section({ id, title, open, children }: { id: string; title: string; open: string; children: React.ReactNode }) {
  return (
    <details className="card" open={open === id}>
      <summary style={{ cursor: 'pointer', fontWeight: 700 }}>{title}</summary>
      <form action={saveContent} style={{ marginTop: 10 }}>
        <input type="hidden" name="section" value={id} />
        {children}
        <p style={{ margin: '12px 0 0' }}><button className="btn">Save this section</button></p>
      </form>
    </details>
  )
}
function Head({ s }: { s: { title: string; sub: string } }) {
  return (
    <>
      <label>Section title</label><input name="title" type="text" defaultValue={s.title} aria-label="Section title" required />
      <label>Line under the title</label><input name="sub" type="text" defaultValue={s.sub} aria-label="Line under the title" />
    </>
  )
}

export default async function WebsiteContent({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; open?: string }> }) {
  const q = await searchParams
  const supabase = await requireOwner()
  const { data } = await supabase.from('platform_settings').select('content, rates').maybeSingle()
  const c = landingOf(data?.content)
  const price = ratesOf(data?.rates)
  const open = q.open ?? 'hero'
  return (
    <>
      <h2>Website Content</h2>
      {q.error ? <p role="alert" className="card no">{q.error}</p> : null}
      {q.ok ? <p role="status" className="card ok">{q.ok}</p> : null}
      <div className="note">The wording of the landing page and what each plan lists can be edited here. Each section saves on its own and shows on the landing page straight away. {data?.content ? 'You are using your own wording.' : 'You are using the original wording.'}</div>
      <div className="card" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <Link className="btn g" href="/" target="_blank">View the landing page</Link>
        <form action={saveContent} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <input type="hidden" name="section" value="restore" />
          <label className="chk" style={{ margin: 0 }}><input type="checkbox" required /> Yes, throw away my wording</label>
          <button className="btn g">Restore original</button>
        </form>
      </div>
      <Section open={open} id="hero" title="Top section">
        <label>Main headline</label><input name="title" type="text" defaultValue={c.hero.title} aria-label="Main headline" required />
        <label>Sub headline</label><textarea name="sub" rows={3} defaultValue={c.hero.sub} aria-label="Sub headline" />
        <p style={{ margin: '12px 0 4px' }}><b>Small highlights under the buttons</b></p>
        <Rows list="chips" cols={[{ key: 'text', label: 'Text' }]} rows={c.hero.chips.map((text) => ({ text }))} />
        <p style={{ margin: '12px 0 4px' }}><b>The sample card</b></p>
        <label>Card title</label><input name="mock_title" type="text" defaultValue={c.hero.mock.title} aria-label="Card title" />
        <Rows list="rows" cols={[{ key: 'label', label: 'Line' }, { key: 'amount', label: 'Amount', width: 160 }]} rows={c.hero.mock.rows.map(([label, amount]) => ({ label, amount }))} spare={1} />
        <label>Small line under the bar</label><input name="mock_hint" type="text" defaultValue={c.hero.mock.hint} aria-label="Small line under the bar" />
        <label>Green line</label><input name="mock_ok" type="text" defaultValue={c.hero.mock.ok} aria-label="Green line" />
      </Section>
      <Section open={open} id="features" title="Features"><Head s={c.features} /><Rows list="items" cols={CARD} rows={c.features.items} /></Section>
      <Section open={open} id="roles" title="Who it is for"><Head s={c.roles} /><Rows list="items" cols={CARD} rows={c.roles.items} /></Section>
      <Section open={open} id="steps" title="Steps"><Head s={c.steps} /><Rows list="items" cols={[{ key: 'title', label: 'Step', width: 240 }, { key: 'text', label: 'Text', area: true }]} rows={c.steps.items} spare={1} /></Section>
      <Section open={open} id="pricing" title="Pricing and what each plan lists">
        <Head s={c.pricing} />
        <p className="hint">These prices are what schools are charged. A new price applies straight away, including to the term in progress: a school that has already paid for this term at the old price would be asked for the difference. Change prices between terms.</p>
        {c.pricing.plans.map((p, i) => (
          <div key={p.name} style={{ marginTop: 14 }}>
            <p style={{ margin: '0 0 4px' }}><b>{p.name}</b></p>
            <label>Price per student per term (₦)</label><input name={`price.${i}`} type="number" min={0} max={1000000} step={1} defaultValue={price[p.name.toLowerCase()]} aria-label={`Price, ${p.name}`} required style={{ maxWidth: 200 }} />
            <label>Words after the price</label><input name={`per.${i}`} type="text" defaultValue={p.per} aria-label={`Words after the price, ${p.name}`} />
            <Rows list={`plan${i}`} cols={[{ key: 'text', label: 'What the plan lists' }, { key: 'on', label: 'Included', width: 90, tick: true }]} rows={p.items} />
          </div>
        ))}
      </Section>
      <Section open={open} id="faq" title="Questions"><Head s={c.faq} /><Rows list="items" cols={[{ key: 'q', label: 'Question', width: 300 }, { key: 'a', label: 'Answer', area: true }]} rows={c.faq.items} /></Section>
      <Section open={open} id="labels" title="Website name, menu and button labels">
        <label>Website name</label><input name="siteName" type="text" maxLength={40} defaultValue={c.labels.siteName} aria-label="Website name" required style={{ maxWidth: 360 }} />
        <p className="hint" style={{ margin: '2px 0 8px' }}>Shown beside the logo on every page and in the browser tab. Sentences inside the product that mention Bloom Campus by name are not changed.</p>
        <div className="row">
          {([['navFeatures', 'Menu: features'], ['navRoles', 'Menu: who it is for'], ['navPricing', 'Menu: pricing'], ['navFaq', 'Menu: questions']] as const).map(([k, label]) => (
            <div key={k}><label>{label}</label><input name={k} type="text" maxLength={40} defaultValue={c.labels[k]} aria-label={label} required /></div>
          ))}
        </div>
        <div className="row">
          {([['create', 'Button: create account'], ['login', 'Button: log in'], ['start', 'Button under the plans']] as const).map(([k, label]) => (
            <div key={k}><label>{label}</label><input name={k} type="text" maxLength={40} defaultValue={c.labels[k]} aria-label={label} required /></div>
          ))}
        </div>
      </Section>
      <Section open={open} id="banner" title="Closing banner">
        <label>Headline</label><input name="title" type="text" defaultValue={c.banner.title} aria-label="Headline" required />
        <label>Line under it</label><input name="text" type="text" defaultValue={c.banner.text} aria-label="Line under it" />
      </Section>
    </>
  )
}
