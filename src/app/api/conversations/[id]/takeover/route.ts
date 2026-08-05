import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { humanTakeoverDeadline } from '@/lib/conversation-handling'
import {maybeUpdateConversationSummary} from '@/lib/services/ai/conversation-summary.service'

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
      .select('id, handling_mode')
      .eq('id', params.id)
      .single()

    if (convError || !conversation) {
      return NextResponse.json({ success: false, error: 'Conversation not found' }, { status: 404 })
    }

    // Update handling mode to human
    const { data: updatedConversation, error } = await supabase
      .from('conversations')
      .update({
        handling_mode: 'human',
        human_takeover_until: humanTakeoverDeadline(),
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
      conversation_id: params.id,
      actor_user_id: user.id,
      activity_type: 'human_takeover',
      description: 'Human took over the conversation',
      actor_type: 'human',
    })
    await maybeUpdateConversationSummary(params.id,'human_takeover_started')

    return NextResponse.json({ success: true, data: updatedConversation })
  } catch (error) {
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
