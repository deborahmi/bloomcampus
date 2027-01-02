import Link from 'next/link'
import { landingContent } from '@/lib/landing-data'
import { PriceEstimate } from './price-estimate'
import { LoginButton } from '@/components/login'
import { Brand } from '@/components/brand'
import { ThemePicker } from '@/components/theme-picker'
import './landing.css'
import './proto.css'

const Cards = ({ items }: { items: { icon: string; title: string; text: string }[] }) => (
  <div className="lp-grid">
    {items.map((f) => (
      <div key={f.title} className="lp-card">
        <div className="ic" aria-hidden="true">{f.icon}</div>
        <h3>{f.title}</h3>
        <p>{f.text}</p>
      </div>
    ))}
  </div>
)

export default async function Home() {
  const { hero, features, roles, steps, pricing, faq, banner, labels } = await landingContent()
  return (
    <div className="lp">
      <header className="lp-nav">
        <Brand name={labels.siteName} />
        <nav aria-label="Page sections">
          <a href="#lp-feat">{labels.navFeatures}</a>
          <a href="#lp-roles">{labels.navRoles}</a>
          <a href="#lp-price">{labels.navPricing}</a>
          <a href="#lp-faq">{labels.navFaq}</a>
        </nav>
        <span className="bc" style={{ display: 'inline-flex', gap: 6 }}><ThemePicker /></span>
        <LoginButton />
      </header>
      <main>
        <section className="lp-hero">
          <div className="lp-in">
            <div>
              <h1>{hero.title}</h1>
              <p className="s">{hero.sub}</p>
              <div className="lp-cta">
                <Link href="/register" className="btn">{labels.create}</Link>
                <LoginButton label={labels.login} />
              </div>
              <div className="lp-chips">
                {hero.chips.map((c) => (
                  <span key={c}>{c}</span>
                ))}
              </div>
            </div>
            <div className="lp-mock">
              <b>{hero.mock.title}</b>
              {hero.mock.rows.map(([name, amount]) => (
                <div key={name} className="r">
                  <span>{name}</span>
                  <b>{amount}</b>
                </div>
              ))}
              <div className="bar" style={{ width: '50%' }} />
              <div className="hint">{hero.mock.hint}</div>
              <p style={{ margin: '10px 0 0' }}>
                <span className="ok">{hero.mock.ok}</span>
              </p>
            </div>
          </div>
        </section>
        <section className="lp-sec" id="lp-feat">
          <div className="lp-in">
            <h2>{features.title}</h2>
            <p className="sub">{features.sub}</p>
            <Cards items={features.items} />
          </div>
        </section>
        <section className="lp-sec alt" id="lp-roles">
          <div className="lp-in">
            <h2>{roles.title}</h2>
            <p className="sub">{roles.sub}</p>
            <Cards items={roles.items} />
          </div>
        </section>
        <section className="lp-sec">
          <div className="lp-in">
            <h2>{steps.title}</h2>
            <p className="sub">{steps.sub}</p>
            <div className="lp-steps">
              {steps.items.map((s) => (
                <div key={s.n} className="lp-step">
                  <div className="n">{s.n}</div>
                  <b>{s.title}</b>
                  <p className="hint">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
        <section className="lp-sec alt" id="lp-price">
          <div className="lp-in">
            <h2>{pricing.title}</h2>
            <p className="sub">{pricing.sub}</p>
            <PriceEstimate plans={pricing.plans.map((p) => ({ name: p.name, price: p.price }))} />
            <div className="plans">
              {pricing.plans.map((p) => (
                <div key={p.name} className="plan">
                  <h3>{p.name}</h3>
                  <div className="pr">₦{p.price.toLocaleString('en-NG')}</div>
                  <div className="hint">{p.per}</div>
                  <ul>
                    {p.items.map((i) => (
                      <li key={i.text} className={i.on ? '' : 'no'}>
                        {i.on ? '✓ ' : <span className="sr-only">Not included: </span>}
                        {i.text}
                      </li>
                    ))}
                    <li>
                      Support: <b>{p.support}</b>
                    </li>
                  </ul>
                </div>
              ))}
            </div>
            <p style={{ textAlign: 'center', marginTop: 16 }}>
              <Link href="/register" className="btn">{labels.start}</Link>
            </p>
          </div>
        </section>
        <section className="lp-sec" id="lp-faq">
          <div className="lp-in" style={{ maxWidth: 760 }}>
            <h2>{faq.title}</h2>
            <p className="sub">{faq.sub}</p>
            {faq.items.map((f) => (
              <details key={f.q}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className="lp-banner">
          <h2>{banner.title}</h2>
          <p>{banner.text}</p>
          <Link href="/register" className="btn">{labels.create}</Link>{' '}
          <LoginButton className="btn line" />
        </section>
      </main>
      <footer className="lp-foot">
        <div className="lp-in">
          <div>
            <Brand name={labels.siteName} />
            <br />
            School management for Nigerian schools.
          </div>
          <div>© 2026 Bloom Campus</div>
        </div>
      </footer>
    </div>
  )
}
