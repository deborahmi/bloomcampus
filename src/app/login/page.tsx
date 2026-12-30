import Link from 'next/link'
import { LoginForm } from '@/components/login'
import '../proto.css'

export default function LoginPage() {
  return (
    <div className="bc bc-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <main className="md" style={{ boxShadow: '0 20px 50px rgba(0,0,0,.12)' }}>
        <h2>Sign in</h2>
        <LoginForm />
        <p className="hint" style={{ margin: '12px 0 0' }}>
          <Link href="/" style={{ textDecoration: 'underline' }}>Back to the home page</Link>
        </p>
      </main>
    </div>
  )
}
