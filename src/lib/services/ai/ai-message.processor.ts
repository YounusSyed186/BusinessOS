import { createServiceSupabaseClient } from '@/lib/supabase/server'
import { WhatsAppProviderFactory } from '@/lib/services/whatsapp/provider.factory'
import { AIService, AIResponse, AIResponseSchema } from './ai.service'
import { buildDeduplicatedHistory, buildStructuredSystemPrompt, ConversationMessage } from './prompt-builder.service'
import { knowledgeRetrievalDecision, retrieveKnowledge } from './rag.service'
import { loadAIContext, requestCustomerName, shouldSearchKnowledge, updateConversationContext } from './structured-context.service'
import { getAIPipelineConfig } from './pipeline-config'
import { measureStage, PipelineMetadata, withTimeout } from './pipeline-timing'
import { logger } from '@/lib/utils/logger'
import {classifyProcessingOperation,completeProcessingOperation,failProcessingOperation,sendIntermediateMessage,startProcessingOperation} from './processing-operation.service'
import {executeRequestedTool} from './controlled-tools.service'
import {maybeUpdateConversationSummary} from './conversation-summary.service'
import { contactValueAppearsInMessage, extractCustomerContact, persistCustomerContact } from './customer-contact.service'
import { appointmentAvailabilityReply, appointmentConfirmationReply, appointmentDraftReply, appointmentErrorReply, customerNameRequest, failureReply } from './response-template.service'

interface JobRow {
  id: string; provider: 'twilio' | 'meta'; provider_message_id: string; inbound_message_id: string; conversation_id: string;
  customer_id: string; request_id: string; attempts: number; reply_sent_at?: string; result?: AIResponse
}

const fallback: AIResponse = { reply: failureReply(), intent: 'human_handoff', confidence: 0, should_handoff: true, should_create_lead: false, should_book_appointment: false, collected_customer_data: {}, sourcesUsed:[] }

export async function processQueuedAIMessage(job: JobRow): Promise<void> {
  const startedAt = performance.now()
  const supabase = await createServiceSupabaseClient()
  const metadata: PipelineMetadata = { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id }
  let ragUsed = false, historyMessageCount = 0, knowledgeMatchCount = 0, replySent = Boolean(job.reply_sent_at), operationId:string|undefined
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
      const decision = knowledgeRetrievalDecision(messageResult.data.content)
      ragUsed = shouldSearchKnowledge(messageResult.data.content) && decision.use
      const classification=classifyProcessingOperation(messageResult.data.content,ragUsed)
      const operation=await startProcessingOperation({conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,operationType:classification.type,metadata:{request_id:job.request_id,rag_used:ragUsed}})
      operationId=operation.id
      const [settingsResult, structured, integrationResult, customerResult] = await measureStage('load_business_context', () => Promise.all([
        supabase.from('business_settings').select('ai_enabled,ai_name,ai_personality,ai_response_style,auto_handoff_enabled').single(),
        loadAIContext(job.conversation_id,job.customer_id),
        supabase.from('integrations').select('provider,is_enabled,config').eq('provider',job.provider).eq('is_enabled',true).single(),
        supabase.from('customers').select('phone_number').eq('id',job.customer_id).single(),
      ]), metadata)
      if (settingsResult.error) throw new Error('Business AI context could not be loaded')
      if (!structured.customer || !structured.conversation) throw new Error('Customer conversation context could not be loaded')
      if (!settingsResult.data.ai_enabled) {
        await supabase.from('ai_processing_operations').update({status:'cancelled',completed_at:new Date().toISOString()}).eq('id',operation.id)
        await supabase.from('ai_message_jobs').update({ status: 'side_effects_completed', side_effects_completed_at: new Date().toISOString() }).eq('id', job.id)
        logger.info('AI pipeline skipped', { ...metadata, reason: 'ai_disabled' })
        return
      }
      const history = buildDeduplicatedHistory(structured.history as ConversationMessage[], messageResult.data as ConversationMessage, config.AI_HISTORY_MESSAGE_LIMIT)
      historyMessageCount = history.length
      const awaitingName=Boolean(structured.conversation.customer_name_requested_at&&!structured.conversation.customer_name_collected_at&&structured.context?.collected_information?.name_collection!=='skipped')
      const directContact=extractCustomerContact(messageResult.data.content,{awaitingName})
      const directPersisted=await persistCustomerContact({customerId:job.customer_id,conversationId:job.conversation_id,existing:structured.customer,details:directContact})
      if(directPersisted.updatedName){structured.customer.name=directPersisted.name;structured.customer.preferred_name=directPersisted.name;structured.customer.name_verified=true;structured.conversation.customer_name_collected_at=new Date().toISOString()}
      if(directPersisted.updatedEmail)structured.customer.email=directPersisted.email
      if(!structured.customer.name&&!structured.customer.preferred_name&&!structured.conversation.customer_name_requested_at){
        await requestCustomerName(job.conversation_id)
        result={reply:customerNameRequest(structured.rules),intent:'general_enquiry',confidence:1,should_handoff:false,should_create_lead:false,should_book_appointment:false,collected_customer_data:{},sourcesUsed:['conversation','customer']}
      } else if(directContact.nameDeclined){
        const collectedInformation={...(structured.context?.collected_information||{}),name_collection:'skipped'}
        await supabase.from('conversation_context').upsert({conversation_id:job.conversation_id,collected_information:collectedInformation},{onConflict:'conversation_id'})
        structured.context={...(structured.context||{}),collected_information:collectedInformation}
      }
      if (integrationResult.error || !integrationResult.data) throw new Error('WhatsApp integration is unavailable')
      const provider = WhatsAppProviderFactory.getProviderFromIntegration(integrationResult.data)
      if (customerResult.error || !customerResult.data) throw new Error('Customer is unavailable')
      const customer=customerResult.data
      let generationFailed=false
      const prepareFinal=async()=>{
        const knowledge = ragUsed ? await retrieveKnowledge(messageResult.data.content, { ...metadata, ragUsed: true }) : { context: '', count: 0, degraded: false }
        knowledgeMatchCount = knowledge.count
        logger.info('RAG decision', { ...metadata, ragUsed, ragSkipReason: decision.use ? undefined : decision.reason, knowledgeMatchCount })
        if(ragUsed&&knowledge.degraded){generationFailed=true;return{...fallback,intent:'human_handoff' as const}}
        if(result)return result
        const systemPrompt = await measureStage('build_prompt', async () => buildStructuredSystemPrompt({settings:settingsResult.data,business:structured.business,hours:structured.hours,closures:structured.closures,rules:structured.rules,customer:structured.customer,conversation:structured.conversation,context:structured.context,services:structured.services,appointmentDraft:structured.context?.appointment_draft,knowledge:ragUsed?knowledge.context:''}), { ...metadata, ragUsed, historyMessageCount, knowledgeMatchCount })
        try {const generation=await measureStage('groq_generation',()=>new AIService().generateResponse(systemPrompt,history),{...metadata,ragUsed,historyMessageCount,knowledgeMatchCount});return await measureStage('parse_ai_result',async()=>generation.result,{...metadata,model:generation.model,inputTokens:generation.inputTokens,outputTokens:generation.outputTokens})}
        catch(error){generationFailed=true;logger.warn('AI generation degraded to fallback',{...metadata,errorName:error instanceof Error?error.name:'UnknownError'});return fallback}
      }
      const work=prepareFinal()
      if(classification.mayBeSlow){
        const elapsed=operation.started_at?Date.now()-Date.parse(operation.started_at):0
        const remainingDelay=Math.max(0,config.AI_INTERMEDIATE_MESSAGE_DELAY_MS-elapsed)
        const raced=await Promise.race([work.then(value=>({value})),new Promise<null>(resolve=>setTimeout(()=>resolve(null),remainingDelay))])
        if(raced===null){await sendIntermediateMessage({operationId:operation.id,conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,providerName:job.provider,provider,to:customer.phone_number,status:classification.status});result=await work}else result=raced.value
      } else result=await work
      const modelName=contactValueAppearsInMessage(result.collected_customer_data.name,messageResult.data.content)?result.collected_customer_data.name:undefined
      const modelEmail=contactValueAppearsInMessage(result.collected_customer_data.email,messageResult.data.content)?result.collected_customer_data.email:undefined
      const modelPersisted=await persistCustomerContact({customerId:job.customer_id,conversationId:job.conversation_id,existing:structured.customer,details:{name:modelName,email:modelEmail,nameCorrection:directContact.nameCorrection,emailCorrection:directContact.emailCorrection}})
      if(modelPersisted.updatedName){structured.customer.name=modelPersisted.name;structured.customer.preferred_name=modelPersisted.name;structured.customer.name_verified=true}
      if(modelPersisted.updatedEmail)structured.customer.email=modelPersisted.email
      const capturedInformation={...(structured.context?.collected_information||{}),...(result.contextUpdates?.collectedInformation||{}),...(directPersisted.updatedName||modelPersisted.updatedName?{customer_name:directPersisted.name||modelPersisted.name}:{}),...(directPersisted.updatedEmail||modelPersisted.updatedEmail?{customer_email:directPersisted.email||modelPersisted.email}:{})}
      result={...result,contextUpdates:{...result.contextUpdates,collectedInformation:capturedInformation}}
      const requestedTool=result.requestedTool
      if(requestedTool&&['createAppointmentDraft','getAppointmentAvailability','confirmAppointment'].includes(requestedTool.name)){
        const toolWork=executeRequestedTool({name:requestedTool.name,arguments:requestedTool.arguments,customerId:job.customer_id,conversationId:job.conversation_id,inboundMessageId:job.inbound_message_id,currentMessage:messageResult.data.content})
        const toolStatus=requestedTool.name==='getAppointmentAvailability'?'checking_availability' as const:requestedTool.name==='confirmAppointment'?'preparing_appointment' as const:null
        try{let toolResult:Record<string,any>;if(toolStatus){if(requestedTool.name==='confirmAppointment')await supabase.from('ai_processing_operations').update({operation_type:'appointment_creation'}).eq('id',operation.id);const raced=await Promise.race([toolWork.then(value=>({value:value as Record<string,any>})),new Promise<null>(resolve=>setTimeout(()=>resolve(null),config.AI_INTERMEDIATE_MESSAGE_DELAY_MS))]);if(raced===null){await sendIntermediateMessage({operationId:operation.id,conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,providerName:job.provider,provider,to:customer.phone_number,status:toolStatus});toolResult=await toolWork as Record<string,any>}else toolResult=raced.value}else toolResult=await toolWork as Record<string,any>
          if(requestedTool.name==='getAppointmentAvailability')result={...result,reply:appointmentAvailabilityReply(structured.rules,toolResult)}
          if(requestedTool.name==='createAppointmentDraft')result={...result,reply:appointmentDraftReply(structured.rules,toolResult,result.reply)}
          if(requestedTool.name==='confirmAppointment')result={...result,reply:appointmentConfirmationReply(structured.rules,toolResult),sourcesUsed:Array.from(new Set([...result.sourcesUsed,'appointments' as const]))}
        }catch(toolError){result={...result,reply:appointmentErrorReply(structured.rules,toolError instanceof Error?toolError.message:'I could not complete that appointment action.'),should_handoff:false}}
      }
      const generatedResult = result
      const delivery = await measureStage('send_whatsapp_reply', () => withTimeout(provider.sendMessage({ to: customer.phone_number, content: generatedResult.reply, messageType: 'text' }), config.WHATSAPP_SEND_TIMEOUT_MS, 'WhatsApp delivery'), metadata)
      if (!delivery.success || !delivery.externalId) throw new Error('WhatsApp delivery failed')
      const { data: outbound, error: recordError } = await supabase.rpc('record_whatsapp_outbound', {
        p_conversation_id: job.conversation_id, p_customer_id: job.customer_id, p_external_message_id: delivery.externalId,
        p_provider: job.provider, p_content: result.reply, p_metadata: { intent: result.intent, confidence: result.confidence, source_message_id: job.inbound_message_id, operation_id: operation.id, rag_used: ragUsed, knowledge_match_count: knowledgeMatchCount }, p_sender_type: 'ai', p_message_type: 'text',
      })
      if (recordError) throw new Error('Outbound message could not be persisted')
      await supabase.from('messages').update({operation_id:operation.id,related_message_id:job.inbound_message_id,message_status:'completed'}).eq('id',outbound?.id)
      await supabase.from('ai_message_jobs').update({ status: 'reply_sent', reply_sent_at: new Date().toISOString(), reply_message_id: outbound?.id, outbound_provider_message_id: delivery.externalId, result }).eq('id', job.id)
      await updateConversationContext(job.conversation_id,job.inbound_message_id,result.intent,{collected_information:result.contextUpdates?.collectedInformation||structured.context?.collected_information||{},missing_information:result.contextUpdates?.missingInformation||structured.context?.missing_information||[],unresolved_questions:result.contextUpdates?.unresolvedQuestions||structured.context?.unresolved_questions||[]})
      await maybeUpdateConversationSummary(job.conversation_id,structured.conversation.detected_intent&&structured.conversation.detected_intent!==result.intent?'intent_changed':'threshold')
      await supabase.from('ai_execution_logs').insert({conversation_id:job.conversation_id,customer_id:job.customer_id,inbound_message_id:job.inbound_message_id,intent:result.intent,confidence:result.confidence,applied_rule_ids:structured.rules.map(rule=>rule.id),tools_called:result.requestedTool?[result.requestedTool]:[],sources_used:result.sourcesUsed,model_name:process.env.GROQ_MODEL||'llama-3.3-70b-versatile',latency_ms:Math.round(performance.now()-startedAt),response_status:result.should_handoff?'handoff':'success'})
      if(generationFailed)await failProcessingOperation(operation.id,new Error('AI generation failed; fallback response sent'))
      else await completeProcessingOperation(operation.id,outbound?.id)
      replySent = true
    }
    if (!result) throw new Error('AI result missing for side effects')
    await measureStage('process_ai_side_effects', () => processSideEffects(job, result), metadata)
    await supabase.from('ai_message_jobs').update({ status: 'side_effects_completed', side_effects_completed_at: new Date().toISOString(), last_error_code: null }).eq('id', job.id)
    logger.info('AI pipeline stage completed', { stage: 'total_ai_pipeline_duration', durationMs: Math.round(performance.now() - startedAt), ...metadata })
    logger.info('AI pipeline completed', { ...metadata, totalDurationMs: Math.round(performance.now() - startedAt), ragUsed, historyMessageCount, knowledgeMatchCount, replySent, leadProcessed: result.should_create_lead, appointmentProcessed: result.should_book_appointment })
  } catch (error) {
    const retry = Math.min(300, 2 ** Math.min(job.attempts, 8))
    if(operationId)await failProcessingOperation(operationId,error)
    await supabase.from('ai_execution_logs').insert({conversation_id:job.conversation_id,customer_id:job.customer_id,inbound_message_id:job.inbound_message_id,latency_ms:Math.round(performance.now()-startedAt),response_status:replySent?'success':'failed',error_message:error instanceof Error?error.message.slice(0,500):'Unknown AI processing error'})
    if(operationId&&!replySent){
      try{const [{data:integration},{data:customer}]=await Promise.all([supabase.from('integrations').select('provider,is_enabled,config').eq('provider',job.provider).eq('is_enabled',true).single(),supabase.from('customers').select('phone_number').eq('id',job.customer_id).single()]);if(integration&&customer){const provider=WhatsAppProviderFactory.getProviderFromIntegration(integration);const content=failureReply();const delivery=await provider.sendMessage({to:customer.phone_number,content,messageType:'text'});if(delivery.success&&delivery.externalId){const {data:outbound}=await supabase.rpc('record_whatsapp_outbound',{p_conversation_id:job.conversation_id,p_customer_id:job.customer_id,p_external_message_id:delivery.externalId,p_provider:job.provider,p_content:content,p_metadata:{operation_id:operationId,source_message_id:job.inbound_message_id,failure_response:true},p_sender_type:'ai',p_message_type:'text'});await supabase.from('messages').update({operation_id:operationId,related_message_id:job.inbound_message_id,message_status:'completed'}).eq('id',outbound?.id);await supabase.from('ai_processing_operations').update({final_message_id:outbound?.id}).eq('id',operationId);await supabase.from('conversations').update({handling_mode:'human'}).eq('id',job.conversation_id);await supabase.from('ai_message_jobs').update({status:'side_effects_completed',reply_sent_at:new Date().toISOString(),reply_message_id:outbound?.id,outbound_provider_message_id:delivery.externalId,side_effects_completed_at:new Date().toISOString(),last_error_code:classifyError(error)}).eq('id',job.id);return}}}catch(failureDeliveryError){logger.warn('Could not deliver AI failure response',{...metadata,errorName:failureDeliveryError instanceof Error?failureDeliveryError.name:'UnknownError'})}
    }
    await supabase.from('ai_message_jobs').update({ status: replySent ? 'reply_sent' : 'failed', available_at: new Date(Date.now() + retry * 1000).toISOString(), last_error_code: classifyError(error), last_error_at: new Date().toISOString() }).eq('id', job.id)
    throw error
  }
}

async function processSideEffects(job: JobRow, result: AIResponse) {
  const supabase = await createServiceSupabaseClient()
  const timeout = getAIPipelineConfig().AI_SIDE_EFFECT_TIMEOUT_MS
  if (result.should_create_lead) {await measureStage('create_or_update_lead', () => withTimeout(Promise.resolve(supabase.from('leads').upsert({ customer_id: job.customer_id, conversation_id: job.conversation_id, source: 'whatsapp', notes: `AI detected lead intent: ${result.intent}`, source_message_id: job.inbound_message_id }, { onConflict: 'source_message_id' })).then(response => { if (response.error) throw response.error }), timeout, 'Lead processing'), { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id });await maybeUpdateConversationSummary(job.conversation_id,'lead_created')}
  // Appointment intent only updates the draft. Persistence requires the validated confirmAppointment backend tool.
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
