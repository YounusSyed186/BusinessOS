import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { createAppointmentSchema, updateAppointmentSchema, paginationSchema } from '@/lib/utils/validation'
import {AppointmentService} from '@/lib/services/appointment.service'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const { page, limit } = paginationSchema.parse({
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
    })

    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = supabase
      .from('appointments')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*), service:services(name), plan:service_plans(name), assigned_employee:employees(display_name)
      `, { count: 'exact' })
    for(const [key,column] of [['status','status'],['service','service_id'],['appointment_type','appointment_type'],['meeting_mode','meeting_mode'],['assigned_employee','assigned_employee_id']] as const){const value=searchParams.get(key);if(value)query=query.eq(column,value)}
    const date=searchParams.get('date');if(date)query=query.eq('appointment_date',date)
    const search=searchParams.get('search');if(search)query=query.or(`customer_name.ilike.%${search}%,customer_phone.ilike.%${search}%,requested_service_name.ilike.%${search}%,requirement_summary.ilike.%${search}%`)
    const { data: appointments, error, count } = await query
      .order('appointment_date', { ascending: false })
      .order('start_time', { ascending: false })
      .range(from, to)

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: appointments,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validatedData = createAppointmentSchema.parse(body)

    // Verify the shared customer and conversation exist.
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id')
      .eq('id', validatedData.customer_id)
      .single()

    if (customerError || !customer) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 })
    }

    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', validatedData.conversation_id)
      .single()

    if (convError || !conversation) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    const [{data:customerDetails},{data:business}]=await Promise.all([supabase.from('customers').select('name,phone_number').eq('id',validatedData.customer_id).single(),supabase.from('business_details').select('timezone').maybeSingle()])
    const appointment=await new AppointmentService().createAppointment(user.id,{customerId:validatedData.customer_id,conversationId:validatedData.conversation_id,title:validatedData.title,appointmentDate:validatedData.appointment_date,startTime:validatedData.start_time,endTime:validatedData.end_time,customerName:validatedData.customer_name||customerDetails?.name||'Unknown',customerPhone:validatedData.customer_phone||customerDetails?.phone_number||'Unknown',customerEmail:validatedData.customer_email||undefined,serviceId:validatedData.service_id||undefined,planId:validatedData.plan_id||undefined,appointmentType:validatedData.appointment_type,meetingMode:validatedData.meeting_mode,timezone:validatedData.timezone||business?.timezone||'UTC',requirementSummary:validatedData.requirement_summary||validatedData.title,chatSummary:validatedData.chat_summary})

    return NextResponse.json({ success: true, data: appointment }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
