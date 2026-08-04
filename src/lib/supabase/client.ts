import { createBrowserClient } from '@supabase/ssr'
import { getPublicEnv } from '@/lib/env'

const publicEnv = getPublicEnv()
const supabaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey)
