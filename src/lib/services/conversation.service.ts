import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { AIOrchestrator } from '@/lib/services/ai/orchestrator.service'
import { IWhatsAppProvider, IncomingMessage } from '@/lib/services/whatsapp/provider.interface'
import { LeadService } from '@/lib/services/lead.service'
import { AppointmentService } from '@/lib/services/appointment.service'
import { logger } from '@/lib/utils/logger'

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
  async processIncomingMessage(message: IncomingMessage, userId: string): Promise<void> {
    // Webhooks do not carry a user's Supabase session. Tenant resolution is
    // performed by the signed webhook route and all writes are then explicitly
    // scoped to that tenant using the server-only client.
    const supabase = await createServiceSupabaseClient()
    const log = logger

    try {
      log.whatsapp('Processing incoming message', this.whatsappProvider.getProviderName(), {
        externalId: message.externalId,
        from: message.from,
        messageType: message.messageType,
      })

      // Find or create customer
      const customer = await this.findOrCreateCustomer(supabase, message.from, userId)
      log.database('Customer resolved', 'findOrCreate', { customerId: customer.id })

      // Find or create conversation
      const conversation = await this.findOrCreateConversation(supabase, customer.id, message)
      log.database('Conversation resolved', 'findOrCreate', { 
        conversationId: conversation.id, 
        handlingMode: conversation.handling_mode 
      })

      // Check for duplicate message (idempotency)
      const { data: existingMessage } = await supabase
        .from('messages')
        .select('id')
        .eq('external_message_id', message.externalId)
        .single()

      if (existingMessage) {
        log.warn('Duplicate message detected, skipping', {
          externalId: message.externalId,
          conversationId: conversation.id,
        })
        return
      }

      // Store incoming message
      const { error: msgError } = await supabase.from('messages').insert({
        conversation_id: conversation.id,
        customer_id: customer.id,
        user_id: conversation.user_id,
        direction: 'inbound',
        sender_type: 'customer',
        message_type: message.messageType,
        content: message.content,
        external_message_id: message.externalId,
        provider: this.whatsappProvider.getProviderName(),
        metadata: message.metadata || {},
      })

      if (msgError) {
        log.error('Failed to store incoming message', msgError, { conversationId: conversation.id })
      } else {
        log.database('Incoming message stored', 'insert', { 
          conversationId: conversation.id, 
          externalId: message.externalId 
        })
      }

      // Update conversation last_message_at
      await supabase
        .from('conversations')
        .update({ last_message_at: new Date().toISOString() })
        .eq('id', conversation.id)

      // Log activity
      await supabase.from('conversation_activity').insert({
        conversation_id: conversation.id,
        user_id: conversation.user_id,
        activity_type: 'message_received',
        description: `Customer sent a ${message.messageType} message`,
        actor_type: 'customer',
      })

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
        from: message.from 
      })
    }
  }

  /**
   * Find or create customer by phone number
   */
  private async findOrCreateCustomer(supabase: any, phoneNumber: string, userId: string): Promise<any> {
    const normalizedPhone = phoneNumber.replace('whatsapp:', '')

    // Try to find existing customer
    const { data: customers } = await supabase
      .from('customers')
      .select('*')
      .eq('phone_number', normalizedPhone)
      .eq('user_id', userId)
      .limit(1)

    if (customers && customers.length > 0) {
      return customers[0]
    }

    // Create new customer
    const { data: customer, error } = await supabase
      .from('customers')
      .insert({
        user_id: userId,
        phone_number: normalizedPhone,
        name: null,
        email: null,
        notes: null,
        tags: [],
        lead_status: 'new',
        lead_score: 0,
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create customer: ${error.message}`)
    }

    return customer
  }

  /**
   * Find or create conversation
   */
  private async findOrCreateConversation(supabase: any, customerId: string, message: IncomingMessage): Promise<any> {
    // Try to find existing open conversation
    const { data: conversations } = await supabase
      .from('conversations')
      .select('*')
      .eq('customer_id', customerId)
      .eq('status', 'open')
      .order('created_at', { ascending: false })
      .limit(1)

    if (conversations && conversations.length > 0) {
      return conversations[0]
    }

    // Get user_id from customer
    const { data: customer } = await supabase
      .from('customers')
      .select('user_id')
      .eq('id', customerId)
      .single()

    // Create new conversation
    const { data: conversation, error } = await supabase
      .from('conversations')
      .insert({
        user_id: customer.user_id,
        customer_id: customerId,
        channel: 'whatsapp',
        provider: this.whatsappProvider.getProviderName(),
        status: 'open',
        handling_mode: 'ai',
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create conversation: ${error.message}`)
    }

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: conversation.id,
      user_id: conversation.user_id,
      activity_type: 'conversation_created',
      description: 'New conversation started',
      actor_type: 'system',
    })

    return conversation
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

      // Get business settings and profile
      log.database('Fetching business settings', 'select', { userId: conversation.user_id })
      const { data: settings } = await supabase
        .from('business_settings')
        .select('*')
        .eq('user_id', conversation.user_id)
        .single()

      const { data: profile } = await supabase
        .from('profiles')
        .select('*')
        .eq('user_id', conversation.user_id)
        .single()

      if (!settings) {
        log.warn('No business settings found', { userId: conversation.user_id })
      }

      // Get conversation history
      const { data: messages } = await supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversation.id)
        .order('created_at', { ascending: true })
        .limit(20)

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
          userId: conversation.user_id,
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
        await this.handleHandoff(supabase, conversation.id, conversation.user_id)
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
          await this.leadService.createLead(conversation.user_id, {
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
            await this.appointmentService.createAppointment(conversation.user_id, appointmentDetails)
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

          // Store AI message
          const { error: storeError } = await supabase.from('messages').insert({
            conversation_id: conversation.id,
            customer_id: customer.id,
            user_id: conversation.user_id,
            direction: 'outbound',
            sender_type: 'ai',
            message_type: 'text',
            content: aiResponse.reply,
            external_message_id: sendResult.externalId,
            provider: this.whatsappProvider.getProviderName(),
            metadata: {
              intent: aiResponse.intent,
              confidence: aiResponse.confidence,
            },
          })

          if (storeError) {
            log.error('Failed to store AI message', storeError, { conversationId: conversation.id })
          }

          // Update conversation last_message_at
          await supabase
            .from('conversations')
            .update({ last_message_at: new Date().toISOString() })
            .eq('id', conversation.id)

          // Log activity
          await supabase.from('conversation_activity').insert({
            conversation_id: conversation.id,
            user_id: conversation.user_id,
            activity_type: 'message_sent',
            description: 'AI sent a message',
            actor_type: 'ai',
          })
        } else {
          log.error('Failed to send AI response', new Error(sendResult.error || 'Unknown error'), {
            conversationId: conversation.id,
            provider: this.whatsappProvider.getProviderName(),
          })
        }
      } else {
        log.warn('AI returned empty reply', { conversationId: conversation.id })
      }
    } catch (error) {
      log.error('Error processing AI response', error, { 
        conversationId: conversation.id,
        customerId: customer.id,
      })
    }
  }

  /**
   * Handle handoff to human
   */
  private async handleHandoff(supabase: any, conversationId: string, userId: string): Promise<void> {
    logger.info('Handing off conversation to human', {
      conversationId,
      userId,
    })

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
      user_id: userId,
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
        user_id: conversation.user_id,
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
      .update({ last_message_at: new Date().toISOString() })
      .eq('id', conversationId)

    // Log activity
    await supabase.from('conversation_activity').insert({
      conversation_id: conversationId,
      user_id: conversation.user_id,
      activity_type: 'message_sent',
      description: 'Human sent a message',
      actor_type: 'human',
    })

    return message
  }
}
