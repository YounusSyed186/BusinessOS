import Link from 'next/link'

export default function SignupPage() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-950 px-4">
      <section className="w-full max-w-md rounded-3xl border border-white/15 bg-white p-8 text-center shadow-2xl">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,var(--primary),var(--ai))] text-xl font-black text-white">B</span>
        <h1 className="mt-5 text-2xl font-bold text-gray-900">Invitation required</h1>
        <p className="mt-3 text-sm leading-6 text-gray-600">
          BusinessOS is an internal company workspace. Ask an administrator to invite your employee email address.
        </p>
        <Link href="/auth/login" className="button-primary mt-6 inline-flex w-full justify-center">
          Return to sign in
        </Link>
      </section>
    </main>
  )
}
