import Link from 'next/link'

export default function Register() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl font-semibold">Create your school account</h1>
      <p>School registration is not open yet. It is being built and will be available here soon.</p>
      <p>
        If your school already has an account, <Link href="/login" className="underline">sign in</Link>.
      </p>
      <Link href="/" className="underline">Back to the home page</Link>
    </main>
  )
}
