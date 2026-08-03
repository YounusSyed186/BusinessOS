import { NextResponse } from 'next/server'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { logger } from '@/lib/utils/logger'
import { safeNextPath } from '@/lib/auth'

export async function GET(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  const requestUrl = new URL(request.url)
  const code = requestUrl.searchParams.get('code')
  const next = safeNextPath(requestUrl.searchParams.get('next'))

  logger.debug('Auth callback initiated', { requestId, code: code ? 'present' : 'missing', next })

  if (code) {
    try {
      logger.debug('Exchanging code for session', { requestId })
      const supabase = await createServerSupabaseClient()
      const { data, error } = await supabase.auth.exchangeCodeForSession(code)
      
      if (error) {
        logger.error('Auth callback: session exchange failed', error, { 
          requestId, 
          errorMessage: error.message 
        })
        return NextResponse.redirect(new URL('/auth/login?error=Authentication failed', requestUrl.origin))
      }

      if (data?.session) {
        const service = await createServiceSupabaseClient()
        const { data: employee } = await service
          .from('employees')
          .select('id,status')
          .eq('user_id', data.session.user.id)
          .maybeSingle()
        if (!employee || employee.status === 'disabled') {
          await supabase.auth.signOut()
          return NextResponse.redirect(new URL('/auth/login?error=Your employee invitation is not active', requestUrl.origin))
        }
        if (employee.status === 'invited') {
          const { error: activationError } = await service
            .from('employees')
            .update({ status: 'active', last_seen_at: new Date().toISOString() })
            .eq('id', employee.id)
          if (activationError) {
            await supabase.auth.signOut()
            return NextResponse.redirect(new URL('/auth/login?error=Employee activation failed', requestUrl.origin))
          }
        }
        logger.info('Auth callback: session created successfully', { 
          requestId, 
          userId: data.session.user.id,
          email: data.session.user.email 
        })
        return NextResponse.redirect(new URL(next, requestUrl.origin))
      }
    } catch (error) {
      logger.error('Auth callback: unexpected error during session exchange', error, { requestId })
      return NextResponse.redirect(new URL('/auth/login?error=Authentication failed', requestUrl.origin))
    }
  } else {
    logger.warn('Auth callback: no code provided', { requestId })
  }

  return NextResponse.redirect(new URL('/auth/login?error=Authentication failed', requestUrl.origin))
}
