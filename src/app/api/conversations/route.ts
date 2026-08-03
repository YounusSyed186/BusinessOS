import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { createConversationSchema, sendMessageSchema, paginationSchema, conversationSearchSchema } from '@/lib/utils/validation'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const filters = conversationSearchSchema.parse({
      search: searchParams.get('search') || undefined,
      status: searchParams.get('status') || undefined,
      handling_mode: searchParams.get('handling_mode') || undefined,
      channel: searchParams.get('channel') || undefined,
      provider: searchParams.get('provider') || undefined,
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
    })

    const from = (filters.page - 1) * filters.limit
    const to = from + filters.limit - 1

    let query = supabase
      .from('conversations')
      .select(`
        *,
        customer:customers(*)
      `, { count: 'exact' })

    // Apply filters
    if (filters.status) {
      query = query.eq('status', filters.status)
    }
    if (filters.handling_mode) {
      query = query.eq('handling_mode', filters.handling_mode)
    }
    if (filters.channel) {
      query = query.eq('channel', filters.channel)
    }
    if (filters.provider) {
      query = query.eq('provider', filters.provider)
    }
    if (filters.search) {
      query = query.or(`customer.name.ilike.%${filters.search}%,customer.phone_number.ilike.%${filters.search}%`)
    }

    const { data: conversations, error, count } = await query
      .order('last_message_at', { ascending: false })
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: conversations,
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / filters.limit),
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
    const validatedData = createConversationSchema.parse(body)

    // Verify the shared customer exists.
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id')
      .eq('id', validatedData.customer_id)
      .single()

    if (customerError || !customer) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 })
    }

    const { data: conversation, error } = await supabase
      .from('conversations')
      .insert({
        created_by: user.id,
        updated_by: user.id,
        ...validatedData,
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: conversation.id,
      actor_user_id: user.id,
      activity_type: 'conversation_created',
      description: `Conversation created via ${validatedData.channel}`,
      actor_type: 'employee',
    })

    return NextResponse.json({ success: true, data: conversation }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
