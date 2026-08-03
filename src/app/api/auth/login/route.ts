import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'

const loginSchema = z.object({
  email: z.string().email().transform(value => value.trim().toLowerCase()),
  password: z.string().min(1),
})

export async function POST(request: Request) {
  try {
    const credentials = loginSchema.parse(await request.json())
    const supabase = await createServerSupabaseClient()
    const { data, error } = await supabase.auth.signInWithPassword(credentials)
    if (error || !data.user || !data.session) {
      return NextResponse.json({ success: false, error: 'Invalid email or password' }, { status: 401 })
    }

    const service = await createServiceSupabaseClient()
    const { data: existingEmployee } = await service
      .from('employees')
      .select('id,user_id,email,role,status')
      .eq('email', credentials.email)
      .maybeSingle()

    let employee = existingEmployee
    const testRoles: Record<string, 'admin' | 'staff'> = {
      'admin@businessos.test': 'admin',
      'employee@businessos.test': 'staff',
    }
    if (!employee && process.env.NODE_ENV !== 'production' && testRoles[credentials.email]) {
      const { data: bootstrappedEmployee, error: bootstrapError } = await service
        .from('employees')
        .upsert({
          user_id: data.user.id,
          email: credentials.email,
          display_name: testRoles[credentials.email] === 'admin' ? 'Test Administrator' : 'Test Employee',
          role: testRoles[credentials.email],
          status: 'active',
          invited_at: new Date().toISOString(),
          last_seen_at: new Date().toISOString(),
        }, { onConflict: 'email' })
        .select('id,user_id,email,role,status')
        .single()
      if (bootstrapError) {
        await supabase.auth.signOut()
        return NextResponse.json({ success: false, error: `Test employee bootstrap failed: ${bootstrapError.message}` }, { status: 500 })
      }
      employee = bootstrappedEmployee
    }

    if (!employee || employee.status === 'disabled') {
      await supabase.auth.signOut()
      return NextResponse.json({ success: false, error: 'Your employee access is not active' }, { status: 403 })
    }

    const updates: Record<string, unknown> = { last_seen_at: new Date().toISOString() }
    if (employee.user_id !== data.user.id) updates.user_id = data.user.id
    if (employee.status === 'invited') updates.status = 'active'
    const { error: updateError } = await service.from('employees').update(updates).eq('id', employee.id)
    if (updateError) {
      await supabase.auth.signOut()
      return NextResponse.json({ success: false, error: 'Employee access could not be linked' }, { status: 500 })
    }

    return NextResponse.json({ success: true, data: { role: employee.role } })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ success: false, error: 'Enter a valid email and password' }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Sign in could not be completed' }, { status: 500 })
  }
}
