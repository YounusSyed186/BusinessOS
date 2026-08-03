import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { AppShell } from '@/components/app-shell'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createServerSupabaseClient()
  const { data: { user }, error } = await supabase.auth.getUser()

  if (error || !user) {
    redirect('/auth/login')
  }

  const { data: employee } = await supabase
    .from('employees')
    .select('role, status')
    .eq('user_id', user.id)
    .maybeSingle()
  if (!employee || employee.status !== 'active') {
    redirect('/auth/login?error=Your employee access is not active')
  }

  return <AppShell userEmail={user.email || 'Account'} role={employee.role}>{children}</AppShell>
}
