import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname
  let response = NextResponse.next({ request })
  const requestId = request.headers.get('x-request-id') || crypto.randomUUID()
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet: Array<{ name: string; value: string; options: CookieOptions }>) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )
  const { data: { user } } = await supabase.auth.getUser()
  const { data: employee } = user
    ? await supabase.from('employees').select('role,status').eq('user_id', user.id).maybeSingle()
    : { data: null }
  const hasActiveAccess = employee?.status === 'active'
  response.headers.set('x-request-id', requestId)

  // Public paths that don't require authentication
  const publicPaths = ['/', '/auth/login', '/auth/signup', '/auth/callback']
  const isPublicPath = path.startsWith('/api/auth/') || path.startsWith('/api/webhooks/') || publicPaths.some(publicPath => 
    path === publicPath || path.startsWith('/auth/')
  )

  if (isPublicPath) {
    if (user && hasActiveAccess && (path === '/auth/login' || path === '/auth/signup')) {
      return redirectWithCookies(new URL('/dashboard', request.url), response)
    }
    return response
  }

  // Protected paths require authentication
  const protectedPaths = ['/api', '/dashboard', '/conversations', '/customers', '/leads', '/appointments', '/knowledge', '/settings', '/integrations']
  const isProtectedPath = protectedPaths.some(protectedPath => 
    path === protectedPath || path.startsWith(protectedPath + '/')
  )

  if (!isProtectedPath) {
    return response
  }

  if (!user || !hasActiveAccess) {
    if (user) await supabase.auth.signOut()
    if (path.startsWith('/api/')) {
      const denied = NextResponse.json(
        { success: false, error: user ? 'Employee access is not active' : 'Unauthorized' },
        { status: user ? 403 : 401 }
      )
      response.cookies.getAll().forEach(cookie => denied.cookies.set(cookie))
      denied.headers.set('x-request-id', requestId)
      return denied
    }
    const loginUrl = new URL('/auth/login', request.url)
    loginUrl.searchParams.set('next', path + request.nextUrl.search)
    if (user) loginUrl.searchParams.set('error', 'Your employee access is not active')
    return redirectWithCookies(loginUrl, response)
  }
  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}

function redirectWithCookies(url: URL, source: NextResponse) {
  const redirect = NextResponse.redirect(url)
  source.cookies.getAll().forEach(cookie => redirect.cookies.set(cookie))
  const requestId = source.headers.get('x-request-id')
  if (requestId) redirect.headers.set('x-request-id', requestId)
  return redirect
}
