'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { logger } from '@/lib/utils/logger'
import { safeNextPath } from '@/lib/auth'

function LoginForm() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const router = useRouter()
  const searchParams = useSearchParams()
  const destination = safeNextPath(searchParams.get('next'))
  const accessError = searchParams.get('error')

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')

    const requestId = Math.random().toString(36).substring(7)
    logger.debug('Login attempt started', { requestId, email })

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      })
      const result = await response.json().catch(() => null)

      if (!response.ok || !result?.success) {
        const message = result?.error || 'Sign in could not be completed.'
        logger.warn('Login failed', { requestId, email, error: message })
        setError(message)
      } else {
        logger.info('Login successful', { requestId, email })
        router.replace(destination)
        router.refresh()
      }
    } catch (err) {
      logger.error('Login unexpected error', err, { requestId, email })
      setError('An unexpected error occurred')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-950 px-4 py-10">
      <div aria-hidden="true" className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(79,70,229,.35),transparent_32%),radial-gradient(circle_at_80%_70%,rgba(124,58,237,.25),transparent_30%)]" />
      <div className="relative w-full max-w-md space-y-8 rounded-3xl border border-white/15 bg-white/95 p-6 shadow-2xl backdrop-blur-xl sm:p-9">
        <div>
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[linear-gradient(145deg,var(--primary),var(--ai))] text-xl font-black text-white">B</span>
          <h1 className="mt-5 text-center text-2xl font-bold tracking-tight text-gray-900">Welcome back</h1>
          <p className="mt-2 text-center text-sm text-gray-600">
            Sign in to your BusinessOS workspace
          </p>
        </div>
        
        <form className="mt-8 space-y-6" onSubmit={handleLogin}>
          {(error || accessError) && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error || accessError}
            </div>
          )}
          
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="button-primary w-full"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

          <p className="text-center text-sm text-gray-500">Access is available by employee invitation only.</p>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return <Suspense fallback={<div className="grid min-h-screen place-items-center text-gray-500">Loading sign in…</div>}><LoginForm /></Suspense>
}
