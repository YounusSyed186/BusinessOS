import { createServiceSupabaseClient } from '@/lib/supabase/server'
import { WhatsAppProviderFactory } from '@/lib/services/whatsapp/provider.factory'
import { AIService, AIResponse, AIResponseSchema } from './ai.service'
import { buildDeduplicatedHistory, buildPrompt, ConversationMessage } from './prompt-builder.service'
import { knowledgeRetrievalDecision } from './rag.service'
import {retrieveRelevantKnowledge,fetchExactKnowledgeValues,fetchCompactCatalogue,fetchCompactCatalogueContext} from '../knowledge/knowledge-retrieval.service'
import {detectIntent} from './intent-detector.service'
import {selectResponseStyleRules,selectRules} from './rule-selector.service'
import { loadAIContext, requestCustomerName, updateConversationContext } from './structured-context.service'
import { getAIPipelineConfig } from './pipeline-config'
import { measureStage, PipelineMetadata, withTimeout } from './pipeline-timing'
import { logger } from '@/lib/utils/logger'
import {classifyProcessingOperation,completeProcessingOperation,failProcessingOperation,raceProcessingWork,sendIntermediateMessage,startProcessingOperation} from './processing-operation.service'
import {executeRequestedTool} from './controlled-tools.service'
import {maybeUpdateConversationSummary} from './conversation-summary.service'
import { contactValueAppearsInMessage, extractCustomerContact, persistCustomerContact } from './customer-contact.service'
import { appendCustomerNameRequest, appointmentAvailabilityReply, appointmentDraftReply, appointmentErrorReply, customerNameRequest, ensureResponseEmoji, failureReply, isGreetingOnlyMessage } from './response-template.service'

interface JobRow {
  id: string; provider: 'twilio' | 'meta'; provider_message_id: string; inbound_message_id: string; conversation_id: string;
  customer_id: string; request_id: string; attempts: number; created_at?:string; reply_sent_at?: string; result?: AIResponse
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
    const {data:newerJobs}=await supabase.from('ai_message_jobs').select('id,inbound_message_id').eq('conversation_id',job.conversation_id).eq('status','pending').gt('created_at',(job as any).created_at||'1970-01-01').order('created_at',{ascending:false}).limit(1)
    if(newerJobs?.length){await supabase.from('ai_message_jobs').update({status:'superseded',superseded_by_job_id:newerJobs[0].id,merged_into_job_id:newerJobs[0].id,skip_reason:'newer_conversation_message'}).eq('id',job.id);logger.info('Conversation jobs coalesced',{conversationId:job.conversation_id,latestJobId:newerJobs[0].id,mergedJobIds:[job.id],supersededJobIds:[job.id]});return}

    let result = job.result ? AIResponseSchema.parse(job.result) : undefined
    if (!replySent) {
      const config = getAIPipelineConfig()
      const decision = knowledgeRetrievalDecision(messageResult.data.content)
      const detectedIntent=detectIntent(messageResult.data.content)
      ragUsed = decision.use && !['list_all_services','business_information','appointment','human_handoff'].includes(detectedIntent)
      const classification=classifyProcessingOperation(messageResult.data.content,ragUsed)
      const operation=await startProcessingOperation({conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,operationType:classification.type,metadata:{request_id:job.request_id,rag_used:ragUsed}})
      operationId=operation.id
      const [settingsResult, structured, integrationResult, customerResult] = await measureStage('load_business_context', () => Promise.all([
        supabase.from('business_settings').select('ai_enabled,ai_name,ai_language,ai_personality,ai_response_style,auto_handoff_enabled').single(),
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
      let appendNameRequest=false
      if(!structured.customer.name&&!structured.customer.preferred_name&&!structured.conversation.customer_name_requested_at){
        await requestCustomerName(job.conversation_id)
        if(isGreetingOnlyMessage(messageResult.data.content))result={reply:customerNameRequest(structured.rules,settingsResult.data.ai_name,structured.business?.business_name),intent:'general_enquiry',confidence:1,should_handoff:false,should_create_lead:false,should_book_appointment:false,collected_customer_data:{},sourcesUsed:['conversation','customer']}
        else appendNameRequest=true
      } else if(directContact.nameDeclined){
        const collectedInformation={...(structured.context?.collected_information||{}),name_collection:'skipped'}
        await supabase.from('conversation_context').upsert({conversation_id:job.conversation_id,collected_information:collectedInformation},{onConflict:'conversation_id'})
        structured.context=structured.context?{...structured.context,collected_information:collectedInformation}:null
      }
      if (integrationResult.error || !integrationResult.data) throw new Error('WhatsApp integration is unavailable')
      const provider = WhatsAppProviderFactory.getProviderFromIntegration(integrationResult.data)
      if (customerResult.error || !customerResult.data) throw new Error('Customer is unavailable')
      const customer=customerResult.data
      let generationFailed=false
      const prepareFinal=async()=>{
        let chunks:any[]=[];try{chunks=ragUsed&&structured.business?.id?await retrieveRelevantKnowledge({businessId:structured.business.id,query:messageResult.data.content}):[]}catch(error){logger.warn('Knowledge retrieval degraded',{...metadata,errorName:error instanceof Error?error.name:'UnknownError'})}
        knowledgeMatchCount = chunks.length
        logger.info('RAG decision', { ...metadata, ragUsed, ragSkipReason: decision.use ? undefined : decision.reason, knowledgeMatchCount })
        if(result)return result
        const exact=await fetchExactKnowledgeValues(chunks);if(detectedIntent==='list_all_services')exact.services=await fetchCompactCatalogue();else if(!chunks.length&&['pricing','service_details','list_all_plans','plan_comparison'].includes(detectedIntent)){const catalogue=await fetchCompactCatalogueContext(messageResult.data.content,detectedIntent==='pricing'||detectedIntent==='list_all_plans');exact.services=catalogue.services;exact.plans=catalogue.plans;logger.info('Structured catalogue fallback used',{...metadata,intent:detectedIntent,servicesIncluded:exact.services.length,plansIncluded:exact.plans.length})}
        const selectedRules=selectRules(structured.rules,detectedIntent,config.AI_RULES_TOKEN_BUDGET)
        const responseStyleRules=selectResponseStyleRules(structured.rules,Math.min(220,config.AI_RULES_TOKEN_BUDGET))
        const promptInput={business:{name:structured.business?.business_name||'Business',shortDescription:structured.business?.short_description,location:[structured.business?.city,structured.business?.state,structured.business?.country].filter(Boolean).join(', '),phone:structured.business?.primary_phone,email:structured.business?.primary_email,website:structured.business?.website_url,workingHours:JSON.stringify(structured.hours),bookingEnabled:Boolean(structured.business?.consultation_enabled)},assistant:{name:settingsResult.data.ai_name,language:settingsResult.data.ai_language,personality:settingsResult.data.ai_personality,responseStyle:settingsResult.data.ai_response_style},customer:{name:structured.customer!.name,preferredName:structured.customer!.preferred_name,email:structured.customer!.email,nameVerified:structured.customer!.name_verified},conversation:{summary:structured.conversation!.conversation_summary,intent:structured.conversation!.detected_intent,unresolvedQuestions:structured.context?.unresolved_questions},currentMessage:messageResult.data.content,history,retrievedKnowledge:chunks,rules:selectedRules,responseStyleRules,services:exact.services,plans:exact.plans,appointment:structured.context?.appointment_draft&&Object.keys(structured.context.appointment_draft).length?{serviceName:structured.context.appointment_draft.requested_service_name,requestedDate:structured.context.appointment_draft.preferred_date,requestedTime:structured.context.appointment_draft.preferred_time,status:'draft',confirmed:false}:null,answerDirectlyAndRequestName:appendNameRequest}
        let prepared=await measureStage('build_prompt',async()=>buildPrompt(promptInput),{...metadata,ragUsed,historyMessageCount,knowledgeMatchCount})
        logger.info('AI prompt prepared',{...metadata,model:process.env.GROQ_MODEL||'llama-3.1-8b-instant',estimatedInputTokenCount:prepared.estimatedInputTokens,inputCharacters:prepared.systemPrompt.length+prepared.messages.reduce((n,m)=>n+m.content.length,0),historyMessagesIncluded:prepared.includedHistoryCount,knowledgeChunksIncluded:prepared.includedKnowledgeIds.length,servicesIncluded:prepared.includedServiceIds.length,plansIncluded:prepared.includedPlanIds.length,rulesIncluded:prepared.includedRuleIds.length,compacted:prepared.compacted,removedSections:prepared.removedSections})
        try {let generation;try{generation=await measureStage('groq_generation',()=>new AIService().generateResponse(prepared.systemPrompt,prepared.messages),{...metadata,ragUsed,historyMessageCount,knowledgeMatchCount})}catch(error){if(!(error instanceof Error)||error.message!=='GROQ_REQUEST_TOO_LARGE')throw error;const original=prepared.estimatedInputTokens;prepared=buildPrompt({...promptInput,forceCompact:true,maxInputTokens:Math.min(config.AI_MAX_INPUT_TOKENS,2500)});logger.warn('Groq 413 compact retry',{...metadata,originalEstimatedTokens:original,compactedEstimatedTokens:prepared.estimatedInputTokens,removedSections:prepared.removedSections,retryCount:1});generation=await new AIService().generateResponse(prepared.systemPrompt,prepared.messages)}logger.info('AI generation completed',{...metadata,model:generation.model,inputTokens:generation.inputTokens,outputTokens:generation.outputTokens,providerLatencyMs:Math.round(performance.now()-startedAt)});return await measureStage('parse_ai_result',async()=>generation.result,{...metadata,model:generation.model,inputTokens:generation.inputTokens,outputTokens:generation.outputTokens})}
        catch(error){generationFailed=true;logger.warn('AI generation degraded to fallback',{...metadata,errorName:error instanceof Error?error.name:'UnknownError'});return fallback}
      }
      const work=prepareFinal()
      if(classification.mayBeSlow){
        const elapsed=operation.started_at?Date.now()-Date.parse(operation.started_at):0
        const raced=await raceProcessingWork(work,Math.max(0,config.AI_INTERMEDIATE_MESSAGE_DELAY_MS-elapsed))
        if(raced.completed)result=raced.value
        else{await sendIntermediateMessage({operationId:operation.id,conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,providerName:job.provider,provider,to:customer.phone_number,status:classification.status});result=await work}
      }else result=await work
      const collectedName = result.collected_customer_data.name ?? undefined
      const collectedEmail = result.collected_customer_data.email ?? undefined
      const modelName=contactValueAppearsInMessage(collectedName,messageResult.data.content)?collectedName:undefined
      const modelEmail=contactValueAppearsInMessage(collectedEmail,messageResult.data.content)?collectedEmail:undefined
      const modelPersisted=await persistCustomerContact({customerId:job.customer_id,conversationId:job.conversation_id,existing:structured.customer,details:{name:modelName,email:modelEmail,nameCorrection:directContact.nameCorrection,emailCorrection:directContact.emailCorrection}})
      if(modelPersisted.updatedName){structured.customer.name=modelPersisted.name;structured.customer.preferred_name=modelPersisted.name;structured.customer.name_verified=true}
      if(modelPersisted.updatedEmail)structured.customer.email=modelPersisted.email
      const capturedInformation={...(structured.context?.collected_information||{}),...(result.contextUpdates?.collectedInformation||{}),...(directPersisted.updatedName||modelPersisted.updatedName?{customer_name:directPersisted.name||modelPersisted.name}:{}),...(directPersisted.updatedEmail||modelPersisted.updatedEmail?{customer_email:directPersisted.email||modelPersisted.email}:{})}
      result={...result,contextUpdates:{...result.contextUpdates,collectedInformation:capturedInformation}}
      const requestedTool=result.requestedTool||inferAppointmentDraftTool(result, messageResult.data.content)
      if(requestedTool&&['createAppointmentDraft','getAppointmentAvailability'].includes(requestedTool.name)){
        if (requestedTool.name === 'createAppointmentDraft') {
          const args = (requestedTool.arguments || {}) as Record<string, any>
          const required = ['preferred_date', 'preferred_time', 'requested_service_name', 'requirement_summary']
          const missing = required.filter(field => !args[field])
          if (missing.length > 0) {
            const heuristics = extractAppointmentDetailsHeuristically(messageResult.data.content, result.reply)
            for (const field of missing) {
              if (heuristics[field]) {
                args[field] = heuristics[field]
              }
            }
          }
          requestedTool.arguments = args
        }
        const toolWork=executeRequestedTool({name:requestedTool.name,arguments:requestedTool.arguments,customerId:job.customer_id,conversationId:job.conversation_id,inboundMessageId:job.inbound_message_id,currentMessage:messageResult.data.content})
        const toolStatus=requestedTool.name==='getAppointmentAvailability'?'checking_availability' as const:'preparing_appointment' as const
        try{let toolResult:Record<string,any>;if(toolStatus){if(requestedTool.name==='createAppointmentDraft')await supabase.from('ai_processing_operations').update({operation_type:'appointment_creation'}).eq('id',operation.id);const raced=await raceProcessingWork(toolWork,config.AI_INTERMEDIATE_MESSAGE_DELAY_MS);if(raced.completed)toolResult=raced.value as Record<string,any>;else{await sendIntermediateMessage({operationId:operation.id,conversationId:job.conversation_id,customerId:job.customer_id,inboundMessageId:job.inbound_message_id,providerName:job.provider,provider,to:customer.phone_number,status:toolStatus});toolResult=await toolWork as Record<string,any>}}else toolResult=await toolWork as Record<string,any>
          if(requestedTool.name==='getAppointmentAvailability')result={...result,reply:appointmentAvailabilityReply(structured.rules,toolResult)}
          if(requestedTool.name==='createAppointmentDraft')result={...result,reply:appointmentDraftReply(structured.rules,toolResult,result.reply),sourcesUsed:toolResult.booked?Array.from(new Set([...result.sourcesUsed,'appointments' as const])):result.sourcesUsed}
        }catch(toolError){result={...result,reply:appointmentErrorReply(structured.rules,toolError instanceof Error?toolError.message:'I could not complete that appointment action.'),should_handoff:false}}
      }
      if(appendNameRequest&&!generationFailed)result={...result,reply:appendCustomerNameRequest(result.reply,structured.rules)}
      if(!generationFailed)result={...result,reply:ensureResponseEmoji(result.reply,result.intent,structured.rules)}
      const {data:newestBeforeSend}=await supabase.from('ai_message_jobs').select('id').eq('conversation_id',job.conversation_id).eq('status','pending').gt('created_at',job.created_at||'1970-01-01').order('created_at',{ascending:false}).limit(1)
      if(newestBeforeSend?.length){await supabase.from('ai_message_jobs').update({status:'superseded',superseded_by_job_id:newestBeforeSend[0].id,merged_into_job_id:newestBeforeSend[0].id,skip_reason:'newer_message_before_delivery'}).eq('id',job.id);await supabase.from('ai_processing_operations').update({status:'cancelled',completed_at:new Date().toISOString()}).eq('id',operation.id);logger.info('Conversation jobs coalesced',{conversationId:job.conversation_id,latestJobId:newestBeforeSend[0].id,mergedJobIds:[job.id],supersededJobIds:[job.id]});return}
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
      await supabase.from('ai_execution_logs').insert({conversation_id:job.conversation_id,customer_id:job.customer_id,inbound_message_id:job.inbound_message_id,intent:result.intent,confidence:result.confidence,applied_rule_ids:structured.rules.map(rule=>rule.id),tools_called:result.requestedTool?[result.requestedTool]:[],sources_used:result.sourcesUsed,model_name:process.env.GROQ_MODEL||'llama-3.1-8b-instant',latency_ms:Math.round(performance.now()-startedAt),response_status:result.should_handoff?'handoff':'success'})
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
  if (result.should_create_lead) {await measureStage('create_or_update_lead', () => withTimeout(createOrUpdateLead(supabase,job,result), timeout, 'Lead processing'), { requestId: job.request_id, provider: job.provider, conversationId: job.conversation_id, messageId: job.inbound_message_id });await maybeUpdateConversationSummary(job.conversation_id,'lead_created')}
  // A complete appointment draft is persisted immediately by the controlled backend tool.
  if (result.should_handoff) await supabase.from('conversations').update({ handling_mode: 'human' }).eq('id', job.conversation_id)
}

async function createOrUpdateLead(supabase: Awaited<ReturnType<typeof createServiceSupabaseClient>>, job: JobRow, result: AIResponse) {
  const values={customer_id:job.customer_id,conversation_id:job.conversation_id,source:'whatsapp',notes:`AI detected lead intent: ${result.intent}`,source_message_id:job.inbound_message_id}
  const {data:existing,error:selectError}=await supabase.from('leads').select('id').eq('source_message_id',job.inbound_message_id).maybeSingle()
  if(selectError)throw selectError
  const response=existing
    ? await supabase.from('leads').update(values).eq('id',existing.id)
    : await supabase.from('leads').insert(values)
  if(response.error)throw response.error
}

export function extractAppointmentDetailsHeuristically(userMessage: string, assistantReply: string): Record<string, string> {
  const result: Record<string, string> = {}

  // 1. Extract Date
  const dateRegex = /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i
  const userDateMatch = userMessage.match(dateRegex)
  if (userDateMatch) {
    result.preferred_date = userDateMatch[1].toLowerCase()
  } else {
    const replyDateMatch = assistantReply.match(dateRegex)
    if (replyDateMatch) {
      result.preferred_date = replyDateMatch[1].toLowerCase()
    }
  }

  // 2. Extract Time
  const timeRegex = /\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i
  const userTimeMatch = userMessage.match(timeRegex)
  if (userTimeMatch) {
    result.preferred_time = userTimeMatch[1].toLowerCase()
  } else {
    const replyTimeMatch = assistantReply.match(timeRegex)
    if (replyTimeMatch) {
      result.preferred_time = replyTimeMatch[1].toLowerCase()
    }
  }

  // 3. Extract Service Name
  const lowerMsg = userMessage.toLowerCase()
  if (lowerMsg.includes('ecomm') || lowerMsg.includes('e-comm') || lowerMsg.includes('website')) {
    result.requested_service_name = "Web Development"
  } else if (lowerMsg.includes('brand')) {
    result.requested_service_name = "Branding"
  } else if (lowerMsg.includes('marketing')) {
    result.requested_service_name = "Digital Marketing"
  } else if (lowerMsg.includes('software')) {
    result.requested_service_name = "Software Development"
  } else if (lowerMsg.includes('app')) {
    result.requested_service_name = "Mobile App Development"
  } else if (lowerMsg.includes('ai') || lowerMsg.includes('automation')) {
    result.requested_service_name = "AI & Digital Transformation"
  }

  // 4. Extract Requirement Summary
  const reqMatch = userMessage.match(/(?:want to|need to|like to)\s+([^,.?!\n]+?)(?=\s+(?:arrange|book|schedule|appointment|my\s+number|my\s+phone|phone|email|\bto\b|\bat\b|\bon\b)|$)/i)
  if (reqMatch) {
    result.requirement_summary = reqMatch[1].trim()
  } else {
    result.requirement_summary = userMessage.slice(0, 150).trim()
  }

  return result
}

function inferAppointmentDraftTool(result: AIResponse, currentMessage: string) {
  if(!result.should_book_appointment&&result.intent!=='appointment_booking')return undefined
  const info=result.contextUpdates?.collectedInformation||{}
  const allowed=['service_id','plan_id','requested_service_name','appointment_type','meeting_mode','preferred_date','preferred_time','timezone','customer_email','requirement_summary','customer_notes']
  const args=Object.fromEntries(Object.entries(info).filter(([key,value])=>allowed.includes(key)&&value!==undefined&&value!==null&&value!==''))
  
  if (result.should_book_appointment && Object.keys(args).length === 0) {
    const heuristics = extractAppointmentDetailsHeuristically(currentMessage, result.reply)
    Object.entries(heuristics).forEach(([key, value]) => {
      if (value) args[key] = value
    })
  }
  
  return Object.keys(args).length?{name:'createAppointmentDraft' as const,arguments:args}:undefined
}

function classifyError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('timed out')) return 'EXTERNAL_TIMEOUT'
  if (message.includes('delivery')) return 'WHATSAPP_SEND_FAILED'
  if (message.includes('context')) return 'BUSINESS_CONTEXT_FAILED'
  return 'AI_PROCESSING_FAILED'
}

export async function processAIMessageBatch(limit = getAIPipelineConfig().AI_WORKER_CONCURRENCY) {
  const supabase = await createServiceSupabaseClient()
  const { data, error } = await supabase.rpc('claim_ai_message_jobs', { p_limit: limit, p_max_attempts: getAIPipelineConfig().AI_JOB_MAX_ATTEMPTS })
  if (error) throw new Error(`Could not claim AI jobs: ${error.message}`)
  let succeeded=0,failed=0;for(const job of(data||[]) as JobRow[]){try{await processQueuedAIMessage(job);succeeded++}catch{failed++}}
  return { claimed: (data||[]).length, succeeded, failed }
}
