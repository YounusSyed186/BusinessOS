import Link from 'next/link'

export default function NotFound() {
  return <main className="grid min-h-screen place-items-center p-6 text-center"><div><h1 className="text-3xl font-bold">Page not found</h1><p className="mt-2 text-gray-600">The page you requested does not exist.</p><Link className="mt-4 inline-block text-primary-600 underline" href="/dashboard">Return to dashboard</Link></div></main>
}
