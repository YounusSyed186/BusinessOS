import { createBrowserClient } from '@supabase/ssr'
import { publicEnv } from '@/lib/env'

const supabaseUrl = publicEnv.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables')
}

export const supabase = createBrowserClient(supabaseUrl, supabaseAnonKey)
