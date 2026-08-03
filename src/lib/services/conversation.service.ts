import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { AIOrchestrator } from '@/lib/services/ai/orchestrator.service'
import { IWhatsAppProvider, IncomingMessage } from '@/lib/services/whatsapp/provider.interface'
import { LeadService } from '@/lib/services/lead.service'
import { AppointmentService } from '@/lib/services/appointment.service'
import { logger } from '@/lib/utils/logger'
import { humanTakeoverDeadline } from '@/lib/conversation-handling'

export class ConversationService {
  private aiOrchestrator: AIOrchestrator
  private whatsappProvider: IWhatsAppProvider
  private leadService: LeadService
  private appointmentService: AppointmentService

  constructor(whatsappProvider: IWhatsAppProvider) {
    this.whatsappProvider = whatsappProvider
    this.aiOrchestrator = new AIOrchestrator()
    this.leadService = new LeadService()
    this.appointmentService = new AppointmentService()
  }

  /**
   * Process incoming message from WhatsApp
   */
  async processIncomingMessage(message: IncomingMessage): Promise<void> {
    const supabase = await createServiceSupabaseClient()
    const log = logger
    const startedAt = Date.now()

    try {
      log.whatsapp('Processing incoming message', this.whatsappProvider.getProviderName(), {
        externalId: message.externalId,
        from: message.from,
        messageType: message.messageType,
      })

      const ingestionStartedAt = Date.now()
      const { data: ingestion, error: ingestionError } = await supabase
        .rpc('ingest_whatsapp_message', {
          p_phone_number: message.from,
          p_external_message_id: message.externalId,
          p_provider: this.whatsappProvider.getProviderName(),
          p_message_type: message.messageType,
          p_content: message.content,
          p_metadata: message.metadata || {},
        })
        .single()
      if (ingestionError || !ingestion) {
        throw new Error(`Failed to ingest incoming message: ${ingestionError?.message || 'empty RPC result'}`)
      }
      const ingestResult = ingestion as {
        customer: any
        conversation: any
        is_duplicate: boolean
        resumed_ai: boolean
      }
      const customer = ingestResult.customer
      const conversation = ingestResult.conversation
      log.database('Inbound message ingested transactionally', 'rpc', {
        customerId: customer.id,
        conversationId: conversation.id,
        handlingMode: conversation.handling_mode,
        resumedAI: ingestResult.resumed_ai,
        durationMs: Date.now() - ingestionStartedAt,
      })

      if (ingestResult.is_duplicate) {
        log.warn('Duplicate message detected, skipping', {
          externalId: message.externalId,
          conversationId: conversation.id,
        })
        return
      }

      // Check if AI should respond
      if (conversation.handling_mode === 'ai') {
        log.ai('AI will process response', { 
          conversationId: conversation.id, 
          handlingMode: conversation.handling_mode 
        })
        await this.processAIResponse(supabase, conversation, customer, message)
      } else {
        log.info('AI handling disabled, message stored only', {
          conversationId: conversation.id,
          handlingMode: conversation.handling_mode,
        })
      }
    } catch (error) {
      log.error('Error processing incoming message', error, { 
        externalId: message.externalId,
        from: message.from,
        durationMs: Date.now() - startedAt,
      })
      throw error
    }
  }

  /**
   * Process AI response
   */
  private async processAIResponse(
    supabase: any,
    conversation: any,
    customer: any,
    message: IncomingMessage
  ): Promise<void> {
    const log = logger

    try {
      log.ai('Starting AI response processing', { 
        conversationId: conversation.id, 
        customerId: customer.id 
      })

      const contextStartedAt = Date.now()
      const [settingsResult, profileResult, messagesResult] = await Promise.all([
        supabase.from('business_settings').select('*').single(),
        supabase.from('profiles').select('*').single(),
        supabase.from('messages').select('*').eq('conversation_id', conversation.id)
          .order('created_at', { ascending: false }).limit(20),
      ])
      if (settingsResult.error) throw new Error(`Failed to load business settings: ${settingsResult.error.message}`)
      if (profileResult.error) throw new Error(`Failed to load business profile: ${profileResult.error.message}`)
      if (messagesResult.error) throw new Error(`Failed to load conversation history: ${messagesResult.error.message}`)
      const settings = settingsResult.data
      const profile = profileResult.data
      const messages = [...(messagesResult.data || [])].reverse()
      log.database('AI context loaded concurrently', 'select', {
        conversationId: conversation.id,
        durationMs: Date.now() - contextStartedAt,
      })

      const messageHistory = messages?.map((msg: any) => ({
        role: msg.sender_type === 'customer' ? 'user' : 'assistant',
        content: msg.content,
      })) || []

      log.ai('Building context for AI', { 
        conversationId: conversation.id,
        messageCount: messageHistory.length,
        settingsAvailable: !!settings,
        profileAvailable: !!profile,
      })

      // Process with AI orchestrator
      log.ai('Calling AI orchestrator', { conversationId: conversation.id })
      const aiResponse = await this.aiOrchestrator.processMessage(
        {
          conversationId: conversation.id,
          customerId: customer.id,
          messages: messageHistory,
          businessSettings: settings,
          businessProfile: profile,
        },
        message.content
      )

      log.ai('AI response received', {
        conversationId: conversation.id,
        intent: aiResponse.intent,
        confidence: aiResponse.confidence,
        shouldHandoff: aiResponse.should_handoff,
        shouldCreateLead: aiResponse.should_create_lead,
        shouldBookAppointment: aiResponse.should_book_appointment,
        replyLength: aiResponse.reply?.length,
      })

      // Check if handoff is needed
      if (aiResponse.should_handoff && settings?.auto_handoff_enabled) {
        log.info('AI triggered handoff', { 
          conversationId: conversation.id,
          reason: aiResponse.intent,
          confidence: aiResponse.confidence,
        })
        await this.handleHandoff(supabase, conversation.id)
        return
      }

      // Create lead if detected
      if (aiResponse.should_create_lead) {
        try {
          log.info('AI detected lead, creating lead record', { 
            conversationId: conversation.id,
            customerId: customer.id,
            intent: aiResponse.intent,
          })
          await this.leadService.createLead(undefined, {
            customerId: customer.id,
            conversationId: conversation.id,
            notes: `AI detected lead intent: ${aiResponse.intent}`,
          })
        } catch (error) {
          log.error('Error creating lead from AI response', error, { 
            conversationId: conversation.id,
            customerId: customer.id,
          })
        }
      }

      // Book appointment if requested
      if (aiResponse.should_book_appointment) {
        try {
          log.info('AI detected appointment request', { 
            conversationId: conversation.id,
            customerId: customer.id,
          })
          const appointmentDetails = this.extractAppointmentDetails(aiResponse, customer.id, conversation.id)
          if (appointmentDetails) {
            await this.appointmentService.createAppointment(undefined, appointmentDetails)
          }
        } catch (error) {
          log.error('Error creating appointment from AI response', error, { 
            conversationId: conversation.id,
            customerId: customer.id,
          })
        }
      }

      // Send AI response
      if (aiResponse.reply) {
        log.whatsapp('Sending AI response to customer', this.whatsappProvider.getProviderName(), {
          conversationId: conversation.id,
          customerPhone: message.from,
          replyPreview: aiResponse.reply.substring(0, 100),
        })

        const deliveryStartedAt = Date.now()
        const sendResult = await this.whatsappProvider.sendMessage({
          to: message.from,
          content: aiResponse.reply,
          messageType: 'text',
        })

        if (sendResult.success && sendResult.externalId) {
          log.whatsapp('AI response sent successfully', this.whatsappProvider.getProviderName(), {
            conversationId: conversation.id,
            externalId: sendResult.externalId,
          })

          const recordingStartedAt = Date.now()
          const { error: recordError } = await supabase.rpc('record_whatsapp_outbound', {
            p_conversation_id: conversation.id,
            p_customer_id: customer.id,
            p_external_message_id: sendResult.externalId,
            p_provider: this.whatsappProvider.getProviderName(),
            p_content: aiResponse.reply,
            p_metadata: { intent: aiResponse.intent, confidence: aiResponse.confidence },
            p_sender_type: 'ai',
            p_message_type: 'text',
          })
          if (recordError) throw new Error(`Failed to record outbound message: ${recordError.message}`)
          log.database('Outbound message recorded transactionally', 'rpc', {
            conversationId: conversation.id,
            durationMs: Date.now() - recordingStartedAt,
          })
        } else {
          log.error('Failed to send AI response', new Error(sendResult.error || 'Unknown error'), {
            conversationId: conversation.id,
            provider: this.whatsappProvider.getProviderName(),
          })
        }
        log.whatsapp('Twilio delivery attempt completed', this.whatsappProvider.getProviderName(), {
          conversationId: conversation.id,
          success: sendResult.success,
          durationMs: Date.now() - deliveryStartedAt,
        })
      } else {
        log.warn('AI returned empty reply', { conversationId: conversation.id })
      }
    } catch (error) {
      log.error('Error processing AI response', error, { 
        conversationId: conversation.id,
        customerId: customer.id,
      })
      throw error
    }
  }

  /**
   * Handle handoff to human
   */
  private async handleHandoff(supabase: any, conversationId: string): Promise<void> {
    logger.info('Handing off conversation to human', { conversationId })

    const { error: updateError } = await supabase
      .from('conversations')
      .update({
        handling_mode: 'human',
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversationId)

    if (updateError) {
      logger.error('Failed to update conversation handling mode', updateError, { conversationId })
      return
    }

    logger.database('Conversation mode updated to human', 'update', { conversationId })

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: conversationId,
      activity_type: 'human_takeover',
      description: 'AI handed off to human (low confidence or explicit request)',
      actor_type: 'ai',
    })

    logger.info('Handoff completed successfully', { conversationId })
  }

  /**
   * Extract appointment details from AI response
   */
  private extractAppointmentDetails(aiResponse: any, customerId: string, conversationId: string): any | null {
    // This is a simplified version - in production, you'd parse the AI response more intelligently
    // For now, we'll create a placeholder that can be enhanced
    if (!aiResponse.should_book_appointment) {
      return null
    }

    // Default to tomorrow at 10 AM if no specific date/time provided
    const tomorrow = new Date()
    tomorrow.setDate(tomorrow.getDate() + 1)
    const appointmentDate = tomorrow.toISOString().split('T')[0]

    return {
      customerId,
      conversationId,
      title: 'Appointment',
      appointmentDate,
      startTime: '10:00',
      endTime: '11:00',
      notes: `AI detected appointment request: ${aiResponse.intent}`,
    }
  }

  /**
   * Send message to customer
   */
  async sendMessage(
    conversationId: string,
    content: string,
    messageType: 'text' | 'image' | 'document' | 'audio' | 'video' = 'text',
    mediaUrl?: string
  ): Promise<any> {
    const supabase = await createServerSupabaseClient()
    const { data: { user } } = await supabase.auth.getUser()

    logger.info('Sending human message', { conversationId, messageType })

    // Get conversation details
    const { data: conversation } = await supabase
      .from('conversations')
      .select('*, customer:customers(*)')
      .eq('id', conversationId)
      .single()

    if (!conversation) {
      logger.warn('Conversation not found for sending message', { conversationId })
      throw new Error('Conversation not found')
    }

    logger.whatsapp('Sending message via provider', this.whatsappProvider.getProviderName(), {
      conversationId,
      customerPhone: conversation.customer?.phone_number,
      messageType,
      contentPreview: content.substring(0, 100),
    })

    // Send message via provider
    const result = await this.whatsappProvider.sendMessage({
      to: `whatsapp:${conversation.customer.phone_number}`,
      content,
      messageType,
      mediaUrl,
    })

    if (!result.success) {
      logger.error('Failed to send message via provider', new Error(result.error), {
        conversationId,
        provider: this.whatsappProvider.getProviderName(),
      })
      throw new Error(result.error || 'Failed to send message')
    }

    logger.whatsapp('Message sent successfully', this.whatsappProvider.getProviderName(), {
      conversationId,
      externalId: result.externalId,
    })

    // Store message
    const { data: message, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        customer_id: conversation.customer_id,
        created_by: user?.id || null,
        direction: 'outbound',
        sender_type: 'human',
        message_type: messageType,
        content,
        external_message_id: result.externalId,
        provider: this.whatsappProvider.getProviderName(),
        metadata: {},
      })
      .select()
      .single()

    if (error) {
      logger.error('Failed to store sent message', error, { conversationId })
    }

    // Update conversation last_message_at
    await supabase
      .from('conversations')
      .update({
        last_message_at: new Date().toISOString(),
        ...(conversation.handling_mode === 'human' && {
          human_takeover_until: humanTakeoverDeadline(),
        }),
      })
      .eq('id', conversationId)

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: conversationId,
      actor_user_id: user?.id || null,
      activity_type: 'message_sent',
      description: 'Human sent a message',
      actor_type: 'human',
    })

    return message
  }
}
