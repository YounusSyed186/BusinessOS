import { createServerSupabaseClient } from '@/lib/supabase/server'

export interface LeadData {
  customerId: string
  conversationId: string
  requirement?: string
  budget?: string
  timeline?: string
  score?: number
  notes?: string
}

export class LeadService {
  /**
   * Create a new lead
   */
  async createLead(userId: string, leadData: LeadData): Promise<any> {
    const supabase = await createServerSupabaseClient()

    // Calculate lead score if not provided
    const score = leadData.score || this.calculateLeadScore(leadData)

    const { data: lead, error } = await supabase
      .from('leads')
      .insert({
        user_id: userId,
        customer_id: leadData.customerId,
        conversation_id: leadData.conversationId,
        status: 'new',
        source: 'whatsapp',
        requirement: leadData.requirement,
        budget: leadData.budget,
        timeline: leadData.timeline,
        score,
        notes: leadData.notes,
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create lead: ${error.message}`)
    }

    // Update customer lead status
    await supabase
      .from('customers')
      .update({
        lead_status: 'new',
        lead_score: score,
      })
      .eq('id', leadData.customerId)

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: leadData.conversationId,
      user_id: userId,
      activity_type: 'lead_created',
      description: 'New lead created',
      actor_type: 'system',
    })

    return lead
  }

  /**
   * Update lead
   */
  async updateLead(userId: string, leadId: string, updates: any): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: lead, error } = await supabase
      .from('leads')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to update lead: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: lead.conversation_id,
      user_id: userId,
      activity_type: 'lead_updated',
      description: `Lead updated: ${updates.status || 'modified'}`,
      actor_type: 'human',
    })

    return lead
  }

  /**
   * Get leads for a user
   */
  async getLeads(userId: string, page: number = 1, limit: number = 20): Promise<any> {
    const supabase = await createServerSupabaseClient()
    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data: leads, error, count } = await supabase
      .from('leads')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `, { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      throw new Error(`Failed to fetch leads: ${error.message}`)
    }

    return {
      leads,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    }
  }

  /**
   * Get lead by ID
   */
  async getLead(userId: string, leadId: string): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: lead, error } = await supabase
      .from('leads')
      .select(`
        *,
        customer:customers(*),
        conversation:conversations(*)
      `)
      .eq('id', leadId)
      .eq('user_id', userId)
      .single()

    if (error) {
      throw new Error('Lead not found')
    }

    return lead
  }

  /**
   * Delete lead
   */
  async deleteLead(userId: string, leadId: string): Promise<void> {
    const supabase = await createServerSupabaseClient()

    const { error } = await supabase
      .from('leads')
      .delete()
      .eq('id', leadId)
      .eq('user_id', userId)

    if (error) {
      throw new Error(`Failed to delete lead: ${error.message}`)
    }
  }

  /**
   * Calculate lead score based on available information
   */
  private calculateLeadScore(leadData: LeadData): number {
    let score = 0

    if (leadData.requirement) score += 25
    if (leadData.budget) score += 25
    if (leadData.timeline) score += 20
    if (leadData.notes) score += 10

    return Math.min(score, 100)
  }

  /**
   * Extract lead information from AI response
   */
  extractLeadFromAIResponse(aiResponse: any, customerId: string, conversationId: string): LeadData | null {
    if (!aiResponse.should_create_lead) {
      return null
    }

    return {
      customerId,
      conversationId,
      requirement: aiResponse.collected_customer_data?.name ? 'Interested in services' : undefined,
      notes: `AI detected lead intent: ${aiResponse.intent}`,
    }
  }
}