import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    await supabase.auth.signOut()
    return NextResponse.redirect(new URL('/auth/login', request.url), { status: 303 })
  } catch (error) {
    return NextResponse.redirect(new URL('/auth/login', request.url), { status: 303 })
  }
}
