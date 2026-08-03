import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { sendMessageSchema } from '@/lib/utils/validation'
import { WhatsAppProviderFactory } from '@/lib/services/whatsapp/provider.factory'
import { ConversationService } from '@/lib/services/conversation.service'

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

    // Verify conversation belongs to user
    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (convError || !conversation) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    const { searchParams } = new URL(request.url)
    const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get('limit') || '50', 10) || 50))
    const offset = Math.max(0, Number.parseInt(searchParams.get('offset') || '0', 10) || 0)

    const { data: messages, error, count } = await supabase
      .from('messages')
      .select('*', { count: 'exact' })
      .eq('conversation_id', params.id)
      .order('created_at', { ascending: true })
      .range(offset, offset + limit - 1)

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: messages,
      pagination: {
        limit,
        offset,
        total: count || 0,
      },
    })
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    // Verify conversation belongs to user
    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('id, customer_id, handling_mode, provider')
      .eq('id', params.id)
      .eq('user_id', user.id)
      .single()

    if (convError || !conversation) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    const body = await request.json()
    const validatedData = sendMessageSchema.parse(body)

    const { data: integration } = await supabase
      .from('integrations')
      .select('provider, config, is_enabled, is_connected')
      .eq('user_id', user.id)
      .eq('provider', conversation.provider || 'meta')
      .eq('is_enabled', true)
      .maybeSingle()
    if (!integration) return NextResponse.json({ success: false, error: 'Messaging integration is not configured or enabled' }, { status: 409 })
    const provider = WhatsAppProviderFactory.getProviderFromIntegration(integration)
    const message = await new ConversationService(provider).sendMessage(
      params.id,
      validatedData.content,
      validatedData.message_type || 'text'
    )
    return NextResponse.json({ success: true, data: message }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
