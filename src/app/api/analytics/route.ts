import { NextResponse } from 'next/server'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    // Get conversation metrics
    const { count: totalConversations } = await supabase
      .from('conversations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    const { count: aiConversations } = await supabase
      .from('conversations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('handling_mode', 'ai')

    const { count: humanConversations } = await supabase
      .from('conversations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('handling_mode', 'human')

    // Get message metrics
    const { count: totalMessages } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    const { count: customerMessages } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('sender_type', 'customer')

    const { count: aiMessages } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('sender_type', 'ai')

    const { count: humanMessages } = await supabase
      .from('messages')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('sender_type', 'human')

    // Get lead metrics
    const { count: totalLeads } = await supabase
      .from('leads')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    const { count: qualifiedLeads } = await supabase
      .from('leads')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .in('status', ['qualified', 'contacted', 'converted'])

    // Get appointment metrics
    const { count: totalAppointments } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    const { count: scheduledAppointments } = await supabase
      .from('appointments')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('status', 'scheduled')

    // Get customer metrics
    const { count: totalCustomers } = await supabase
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', user.id)

    // Calculate handoff rate
    const handoffRate = (totalConversations || 0) > 0 
      ? ((humanConversations || 0) / (totalConversations || 1)) * 100 
      : 0

    // Calculate AI response rate
    const aiResponseRate = (customerMessages || 0) > 0 
      ? ((aiMessages || 0) / (customerMessages || 1)) * 100 
      : 0

    return NextResponse.json({
      success: true,
      data: {
        conversations: {
          total: totalConversations || 0,
          ai: aiConversations || 0,
          human: humanConversations || 0,
          handoffRate: Math.round(handoffRate * 100) / 100,
        },
        messages: {
          total: totalMessages || 0,
          customer: customerMessages || 0,
          ai: aiMessages || 0,
          human: humanMessages || 0,
          aiResponseRate: Math.round(aiResponseRate * 100) / 100,
        },
        leads: {
          total: totalLeads || 0,
          qualified: qualifiedLeads || 0,
        },
        appointments: {
          total: totalAppointments || 0,
          scheduled: scheduledAppointments || 0,
        },
        customers: {
          total: totalCustomers || 0,
        },
      },
    })
  } catch (error) {
    console.error('Error fetching analytics:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
export const dynamic = 'force-dynamic'
