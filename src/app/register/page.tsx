import Link from 'next/link'
import { Brand } from '@/components/brand'
import { naira } from '@/lib/plans'
import { rates } from '@/lib/rates'
import { RegisterForm } from './form'
import '../proto.css'

export const metadata = { title: 'Create your school account · Bloom Campus' }

export default async function Register() {
  const price = await rates()
  return (
    <div className="bc bc-page" style={{ minHeight: '100vh' }}>
      <div className="top"><Link href="/" aria-label="Bloom Campus home"><Brand /></Link></div>
      <section className="mp" style={{ maxWidth: 680, margin: '24px auto', padding: '0 14px' }}>
        <h2>Create your school account</h2>
        <div className="note">Tell us about the school and yourself. Bloom Campus approves each new school before it opens, usually after a quick call to the phone number you give.</div>
        <div className="card">
          <RegisterForm prices={Object.fromEntries(Object.entries(price).map(([k, v]) => [k, naira(v)]))} />
        </div>
      </section>
    </div>
  )
}
