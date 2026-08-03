import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export default async function IntegrationsLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/auth/login')
  const { data: employee } = await supabase
    .from('employees')
    .select('role,status')
    .eq('user_id', user.id)
    .maybeSingle()
  if (employee?.status !== 'active' || employee.role !== 'admin') redirect('/dashboard')
  return children
}
