import { createServiceSupabaseClient } from '@/lib/supabase/server'
import { WhatsAppProviderFactory } from '@/lib/services/whatsapp/provider.factory'
import { AIService, AIResponse, AIResponseSchema } from './ai.service'
import { buildDeduplicatedHistory, buildSystemPrompt, compactBusinessContext, ConversationMessage } from './prompt-builder.service'
import { knowledgeRetrievalDecision, retrieveKnowledge } from './rag.service'
import { getAIPipelineConfig } from './pipeline-config'
import { measureStage, PipelineMetadata, withTimeout } from './pipeline-timing'
import { logger } from '@/lib/utils/logger'

interface JobRow {
  id: string; provider: 'twilio' | 'meta'; provider_message_id: string; inbound_message_id: string; conversation_id: string;
  customer_id: string; request_id: string; attempts: number; reply_sent_at?: string; result?: AIResponse
}

const fallback: AIResponse = { reply: "Thanks for your message. I'm having trouble retrieving the details right now. A team member can assist you shortly.", intent: 'handoff_request', confidence: 0, should_handoff: true, should_create_lead: false, should_book_appointment: false, collected_customer_data: {} }

export async function processQueuedAIMessage(job: JobRow): Promise<void> {
  const startedAt = performance.now()
  const supabase = await createServiceSupabaseClient()
  const metadata: PipelineMetadata = { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id }
  let ragUsed = false, historyMessageCount = 0, knowledgeMatchCount = 0, replySent = Boolean(job.reply_sent_at)
  try {
    const [messageResult, conversationResult] = await Promise.all([
      supabase.from('messages').select('id,content,sender_type,created_at,customer_id').eq('id', job.inbound_message_id).single(),
      supabase.from('conversations').select('id,handling_mode,customer_id').eq('id', job.conversation_id).single(),
    ])
    if (messageResult.error || !messageResult.data) throw new Error('Inbound message not found')
    if (conversationResult.error || !conversationResult.data) throw new Error('Conversation not found')
    if (conversationResult.data.handling_mode !== 'ai') {
      await supabase.from('ai_message_jobs').update({ status: 'side_effects_completed', side_effects_completed_at: new Date().toISOString(), last_error_code: null }).eq('id', job.id)
      logger.info('AI pipeline skipped', { ...metadata, reason: 'human_takeover' })
      return
    }

    let result = job.result ? AIResponseSchema.parse(job.result) : undefined
    if (!replySent) {
      const config = getAIPipelineConfig()
      const [settingsResult, profileResult, historyResult] = await measureStage('load_business_context', () => Promise.all([
        supabase.from('business_settings').select('ai_enabled,ai_name,ai_personality,ai_response_style,auto_handoff_enabled').single(),
        supabase.from('profiles').select('id,business_name,business_description,business_phone,business_email,business_address,website').single(),
        measureStage('load_conversation_history', () => Promise.resolve(supabase.from('messages').select('id,sender_type,content,created_at').eq('conversation_id', job.conversation_id).order('created_at', { ascending: false }).limit(config.AI_HISTORY_MESSAGE_LIMIT)), metadata),
      ]), metadata)
      if (settingsResult.error || profileResult.error || historyResult.error) throw new Error('Business AI context could not be loaded')
      if (!settingsResult.data.ai_enabled) {
        await supabase.from('ai_message_jobs').update({ status: 'side_effects_completed', side_effects_completed_at: new Date().toISOString() }).eq('id', job.id)
        logger.info('AI pipeline skipped', { ...metadata, reason: 'ai_disabled' })
        return
      }
      const history = buildDeduplicatedHistory((historyResult.data || []) as ConversationMessage[], messageResult.data as ConversationMessage, config.AI_HISTORY_MESSAGE_LIMIT)
      historyMessageCount = history.length
      const decision = knowledgeRetrievalDecision(messageResult.data.content)
      ragUsed = decision.use
      const knowledge = decision.use ? await retrieveKnowledge(messageResult.data.content, { ...metadata, ragUsed: true }) : { context: '', count: 0, degraded: false }
      knowledgeMatchCount = knowledge.count
      logger.info('RAG decision', { ...metadata, ragUsed, ragSkipReason: decision.use ? undefined : decision.reason, knowledgeMatchCount })
      const systemPrompt = await measureStage('build_prompt', async () => buildSystemPrompt(compactBusinessContext(settingsResult.data, profileResult.data), knowledge.context), { ...metadata, ragUsed, historyMessageCount, knowledgeMatchCount })
      try {
        const generation = await measureStage('groq_generation', () => new AIService().generateResponse(systemPrompt, history), { ...metadata, ragUsed, historyMessageCount, knowledgeMatchCount })
        result = await measureStage('parse_ai_result', async () => generation.result, { ...metadata, model: generation.model, inputTokens: generation.inputTokens, outputTokens: generation.outputTokens })
      } catch (error) {
        logger.warn('AI generation degraded to fallback', { ...metadata, errorName: error instanceof Error ? error.name : 'UnknownError' })
        result = fallback
      }
      const { data: integration, error: integrationError } = await supabase.from('integrations').select('provider,is_enabled,config').eq('provider', job.provider).eq('is_enabled', true).single()
      if (integrationError || !integration) throw new Error('WhatsApp integration is unavailable')
      const provider = WhatsAppProviderFactory.getProviderFromIntegration(integration)
      const { data: customer, error: customerError } = await supabase.from('customers').select('phone_number').eq('id', job.customer_id).single()
      if (customerError || !customer) throw new Error('Customer is unavailable')
      const generatedResult = result
      const delivery = await measureStage('send_whatsapp_reply', () => withTimeout(provider.sendMessage({ to: customer.phone_number, content: generatedResult.reply, messageType: 'text' }), config.WHATSAPP_SEND_TIMEOUT_MS, 'WhatsApp delivery'), metadata)
      if (!delivery.success || !delivery.externalId) throw new Error('WhatsApp delivery failed')
      const { data: outbound, error: recordError } = await supabase.rpc('record_whatsapp_outbound', {
        p_conversation_id: job.conversation_id, p_customer_id: job.customer_id, p_external_message_id: delivery.externalId,
        p_provider: job.provider, p_content: result.reply, p_metadata: { intent: result.intent, confidence: result.confidence, source_message_id: job.inbound_message_id }, p_sender_type: 'ai', p_message_type: 'text',
      })
      if (recordError) throw new Error('Outbound message could not be persisted')
      await supabase.from('ai_message_jobs').update({ status: 'reply_sent', reply_sent_at: new Date().toISOString(), reply_message_id: outbound?.id, outbound_provider_message_id: delivery.externalId, result }).eq('id', job.id)
      replySent = true
    }
    if (!result) throw new Error('AI result missing for side effects')
    await measureStage('process_ai_side_effects', () => processSideEffects(job, result), metadata)
    await supabase.from('ai_message_jobs').update({ status: 'side_effects_completed', side_effects_completed_at: new Date().toISOString(), last_error_code: null }).eq('id', job.id)
    logger.info('AI pipeline stage completed', { stage: 'total_ai_pipeline_duration', durationMs: Math.round(performance.now() - startedAt), ...metadata })
    logger.info('AI pipeline completed', { ...metadata, totalDurationMs: Math.round(performance.now() - startedAt), ragUsed, historyMessageCount, knowledgeMatchCount, replySent, leadProcessed: result.should_create_lead, appointmentProcessed: result.should_book_appointment })
  } catch (error) {
    const retry = Math.min(300, 2 ** Math.min(job.attempts, 8))
    await supabase.from('ai_message_jobs').update({ status: replySent ? 'reply_sent' : 'failed', available_at: new Date(Date.now() + retry * 1000).toISOString(), last_error_code: classifyError(error), last_error_at: new Date().toISOString() }).eq('id', job.id)
    throw error
  }
}

async function processSideEffects(job: JobRow, result: AIResponse) {
  const supabase = await createServiceSupabaseClient()
  const timeout = getAIPipelineConfig().AI_SIDE_EFFECT_TIMEOUT_MS
  if (result.should_create_lead) await measureStage('create_or_update_lead', () => withTimeout(Promise.resolve(supabase.from('leads').upsert({ customer_id: job.customer_id, conversation_id: job.conversation_id, source: 'whatsapp', notes: `AI detected lead intent: ${result.intent}`, source_message_id: job.inbound_message_id }, { onConflict: 'source_message_id' })).then(response => { if (response.error) throw response.error }), timeout, 'Lead processing'), { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id })
  if (result.should_book_appointment) {
    const date = new Date(); date.setDate(date.getDate() + 1); const key = `${job.inbound_message_id}:appointment`
    await measureStage('create_appointment', () => withTimeout(Promise.resolve(supabase.from('appointments').upsert({ customer_id: job.customer_id, conversation_id: job.conversation_id, title: 'Appointment', appointment_date: date.toISOString().slice(0, 10), start_time: '10:00', end_time: '11:00', notes: `AI detected appointment request: ${result.intent}`, idempotency_key: key }, { onConflict: 'idempotency_key' })).then(response => { if (response.error) throw response.error }), timeout, 'Appointment processing'), { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id })
  }
  if (result.should_handoff) await supabase.from('conversations').update({ handling_mode: 'human' }).eq('id', job.conversation_id)
}

function classifyError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('timed out')) return 'EXTERNAL_TIMEOUT'
  if (message.includes('delivery')) return 'WHATSAPP_SEND_FAILED'
  if (message.includes('context')) return 'BUSINESS_CONTEXT_FAILED'
  return 'AI_PROCESSING_FAILED'
}

export async function processAIMessageBatch(limit = 5) {
  const supabase = await createServiceSupabaseClient()
  const { data, error } = await supabase.rpc('claim_ai_message_jobs', { p_limit: limit, p_max_attempts: getAIPipelineConfig().AI_JOB_MAX_ATTEMPTS })
  if (error) throw new Error(`Could not claim AI jobs: ${error.message}`)
  const outcomes = await Promise.allSettled(((data || []) as JobRow[]).map(processQueuedAIMessage))
  return { claimed: outcomes.length, succeeded: outcomes.filter(item => item.status === 'fulfilled').length, failed: outcomes.filter(item => item.status === 'rejected').length }
}
