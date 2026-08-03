import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'

const inviteSchema = z.object({
  email: z.string().email().transform(value => value.trim().toLowerCase()),
  display_name: z.string().trim().max(100).optional(),
  role: z.enum(['admin', 'staff']).default('staff'),
})

const updateSchema = z.object({
  id: z.string().uuid(),
  role: z.enum(['admin', 'staff']).optional(),
  status: z.enum(['active', 'disabled']).optional(),
}).refine(value => value.role || value.status, 'A role or status change is required')

async function requireAdmin() {
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return null
  const { data: employee } = await supabase
    .from('employees')
    .select('id,role,status')
    .eq('user_id', user.id)
    .maybeSingle()
  if (employee?.status !== 'active' || employee.role !== 'admin') return null
  return { user, employee }
}

export async function GET() {
  const admin = await requireAdmin()
  if (!admin) return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 })
  const service = await createServiceSupabaseClient()
  const { data, error } = await service
    .from('employees')
    .select('id,user_id,email,display_name,role,status,invited_at,last_seen_at')
    .order('created_at', { ascending: true })
  if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
  return NextResponse.json({ success: true, data: data || [] })
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 })
    const input = inviteSchema.parse(await request.json())
    const service = await createServiceSupabaseClient()
    const redirectTo = `${new URL(request.url).origin}/api/auth/callback?next=/dashboard`
    const { data: invitation, error: inviteError } = await service.auth.admin.inviteUserByEmail(input.email, { redirectTo })
    if (inviteError || !invitation.user) {
      return NextResponse.json({ success: false, error: inviteError?.message || 'Invitation failed' }, { status: 400 })
    }
    const { data, error } = await service.from('employees').upsert({
      user_id: invitation.user.id,
      email: input.email,
      display_name: input.display_name || null,
      role: input.role,
      status: 'invited',
      invited_by: admin.user.id,
      invited_at: new Date().toISOString(),
    }, { onConflict: 'email' }).select('id,email,display_name,role,status,invited_at').single()
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    return NextResponse.json({ success: true, data }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Invalid employee details', details: error.flatten() }, { status: 400 })
    return NextResponse.json({ success: false, error: 'Unable to invite employee' }, { status: 500 })
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin()
    if (!admin) return NextResponse.json({ success: false, error: 'Admin access required' }, { status: 403 })
    const input = updateSchema.parse(await request.json())
    if (input.id === admin.employee.id && (input.role === 'staff' || input.status === 'disabled')) {
      return NextResponse.json({ success: false, error: 'You cannot remove your own admin access' }, { status: 409 })
    }
    const service = await createServiceSupabaseClient()
    const updates: Record<string, unknown> = { updated_by: admin.user.id }
    if (input.role) updates.role = input.role
    if (input.status) updates.status = input.status
    const { data, error } = await service.from('employees').update(updates).eq('id', input.id)
      .select('id,email,display_name,role,status,invited_at,last_seen_at').single()
    if (error) return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    return NextResponse.json({ success: true, data })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ success: false, error: 'Invalid employee update', details: error.flatten() }, { status: 400 })
    return NextResponse.json({ success: false, error: 'Unable to update employee' }, { status: 500 })
  }
}
