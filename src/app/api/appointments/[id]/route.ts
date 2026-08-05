import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { updateAppointmentSchema } from '@/lib/utils/validation'

export async function GET(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { data: appointment, error } = await supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*), service:services(name), plan:service_plans(name), assigned_employee:employees(display_name)
      `)
      .eq('id', params.id)
      .single()

    if (error) {
      return NextResponse.json({ success: false, error: 'Appointment not found' }, { status: 404 })
    }

    return NextResponse.json({ success: true, data: appointment })
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function PUT(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validatedData = updateAppointmentSchema.parse(body)
    const lifecycle = validatedData.status === 'cancelled' ? {cancelled_at:new Date().toISOString()} : validatedData.status === 'completed' ? {completed_at:new Date().toISOString()} : validatedData.status === 'confirmed' ? {confirmed_at:new Date().toISOString()} : {}

    const { data: appointment, error } = await supabase
      .from('appointments')
      .update({
        ...validatedData,
        ...lifecycle,
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .select()
      .single()

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: appointment.conversation_id,
      actor_user_id: user.id,
      activity_type: 'appointment_updated',
      description: `Appointment updated: ${appointment.title}`,
      actor_type: 'human',
    })

    return NextResponse.json({ success: true, data: appointment })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { error } = await supabase
      .from('appointments')
      .delete()
      .eq('id', params.id)

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({ success: true, message: 'Appointment deleted successfully' })
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
