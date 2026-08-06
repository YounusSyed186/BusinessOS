import 'groq-sdk/shims/node'
import Groq from 'groq-sdk'
import { z } from 'zod'
import { getAIPipelineConfig } from './pipeline-config'
import { withTimeout } from './pipeline-timing'

export const AIResponseSchema = z.object({
  reply: z.string().trim().min(1), intent: z.enum(['general_enquiry','business_information','service_enquiry','plan_enquiry','lead_capture','appointment_booking','appointment_change','human_handoff','unknown']).default('unknown'), confidence: z.number().min(0).max(1).default(0.5),
  should_handoff: z.boolean().default(false), should_create_lead: z.boolean().default(false), should_book_appointment: z.boolean().default(false),
  collected_customer_data: z.object({ name: z.string().nullable().optional(), email: z.string().nullable().optional(), phone: z.string().nullable().optional() }).default({}),
  customerName: z.object({ detected:z.boolean(), value:z.string().optional(), needsConfirmation:z.boolean().optional() }).optional(),
  contextUpdates: z.object({ collectedInformation:z.record(z.unknown()).optional(), missingInformation:z.array(z.string()).optional(), unresolvedQuestions:z.array(z.string()).optional() }).optional(),
  requestedTool: z.object({ name:z.enum(['getBusinessDetails','getBusinessHours','getActiveServices','getServiceDetails','getServicePlans','getPlanDetails','comparePlans','getCustomerContext','updateCustomerName','getAppointmentAvailability','createAppointmentDraft','updateConversationContext','searchKnowledge','createLead','requestHumanHandoff']), arguments:z.record(z.unknown()) }).optional(),
  sourcesUsed: z.array(z.enum(['conversation','customer','business_details','business_hours','services','plans','appointments','knowledge'])).default([]),
})
export type AIResponse = z.infer<typeof AIResponseSchema>
export interface AIGeneration { result: AIResponse; model: string; inputTokens?: number; outputTokens?: number }

const intentAliases:Record<string,AIResponse['intent']>={general:'general_enquiry',greeting:'general_enquiry',list_all_services:'service_enquiry',service_details:'service_enquiry',pricing:'plan_enquiry',list_all_plans:'plan_enquiry',plan_comparison:'plan_enquiry',appointment:'appointment_booking',customer_support:'human_handoff',business_info:'business_information',handoff:'human_handoff'}
const allowedSources=new Set(['conversation','customer','business_details','business_hours','services','plans','appointments','knowledge'])
const allowedTools=new Set(['getBusinessDetails','getBusinessHours','getActiveServices','getServiceDetails','getServicePlans','getPlanDetails','comparePlans','getCustomerContext','updateCustomerName','getAppointmentAvailability','createAppointmentDraft','updateConversationContext','searchKnowledge','createLead','requestHumanHandoff'])
const asRecord=(value:unknown):Record<string,unknown>|undefined=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:undefined
const asStringArray=(value:unknown)=>Array.isArray(value)?value.filter((item):item is string=>typeof item==='string') : undefined
const replyKeys=['reply','response','message','answer','text','content','output','final','final_answer']
function findReply(value:unknown,depth=0):string|undefined{
  if(depth>3)return undefined
  if(typeof value==='string'&&value.trim())return value
  const record=asRecord(value)
  if(!record)return undefined
  for(const key of replyKeys){const found=findReply(record[key],depth+1);if(found)return found}
  for(const key of Object.keys(record)){
    if(replyKeys.includes(key))continue
    const child=record[key]
    if(child&&typeof child==='object'&&!Array.isArray(child)){
      const found=findReply(child,depth+1)
      if(found)return found
    }
  }
  return undefined
}
export function normalizeAIResponsePayload(value:unknown):unknown{
  if(!value||typeof value!=='object'||Array.isArray(value))return value
  const payload={...(value as Record<string,unknown>)}
  if(typeof payload.reply!=='string'||!payload.reply.trim()){
    const alias=findReply(payload)
    if(alias)payload.reply=alias
  }
  if(typeof payload.intent==='string'){const intent=payload.intent.trim().toLowerCase().replace(/[ -]+/g,'_');payload.intent=intentAliases[intent]||AIResponseSchema.shape.intent.safeParse(intent).success?intentAliases[intent]||intent:'unknown'}
  const context=asRecord(payload.contextUpdates)
  if(context){
    const collected=asRecord(context.collectedInformation)||asRecord(context.collected_information)
    const missing=asStringArray(context.missingInformation)||asStringArray(context.missing_information)
    const unresolved=asStringArray(context.unresolvedQuestions)||asStringArray(context.unresolved_questions)
    const normalizedContext:Record<string,unknown>={}
    if(collected)normalizedContext.collectedInformation=collected
    if(missing)normalizedContext.missingInformation=missing
    if(unresolved)normalizedContext.unresolvedQuestions=unresolved
    payload.contextUpdates=Object.keys(normalizedContext).length?normalizedContext:undefined
  }else payload.contextUpdates=undefined
  const requestedTool=asRecord(payload.requestedTool)||asRecord(payload.requested_tool)
  if(requestedTool&&typeof requestedTool.name==='string'&&allowedTools.has(requestedTool.name)){
    const args=asRecord(requestedTool.arguments)||asRecord(requestedTool.args)||{}
    payload.requestedTool={name:requestedTool.name,arguments:args}
    if(typeof payload.reply!=='string'||!payload.reply.trim())payload.reply='I will check that and prepare the next step.'
  }else payload.requestedTool=undefined
  if(Array.isArray(payload.sourcesUsed))payload.sourcesUsed=Array.from(new Set(payload.sourcesUsed.filter((source):source is string=>typeof source==='string'&&allowedSources.has(source))))
  else payload.sourcesUsed=[]
  const customerData = asRecord(payload.collected_customer_data)
  if (customerData) {
    const cleaned: Record<string, string> = {}
    for (const key of ['name', 'email', 'phone']) {
      const v = customerData[key]
      if (typeof v === 'string' && v.trim()) {
        cleaned[key] = v.trim()
      }
    }
    payload.collected_customer_data = cleaned
  }
  return payload
}

export class AIService {
  private readonly groq: Groq
  readonly model: string

  constructor() {
    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured')
    this.groq = new Groq({ apiKey })
    this.model = process.env.GROQ_MODEL || 'llama-3.1-8b-instant'
  }

  async generateResponse(systemPrompt: string, conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>): Promise<AIGeneration> {
    const config = getAIPipelineConfig()
    let completion:any
    for(let attempt=0;;attempt++){try{completion=await withTimeout(this.groq.chat.completions.create({messages:[{role:'system',content:systemPrompt},...conversationHistory],model:this.model,temperature:0.3,max_tokens:config.AI_MAX_OUTPUT_TOKENS,response_format:{type:'json_object'}}),config.AI_GENERATION_TIMEOUT_MS,'AI generation');break}catch(error:any){const status=error?.status||error?.response?.status;if(status===413)throw Object.assign(new Error('GROQ_REQUEST_TOO_LARGE'),{status});if(status!==429||attempt>=config.AI_MAX_RETRIES)throw error;const header=Number(error?.headers?.get?.('retry-after'));await new Promise(resolve=>setTimeout(resolve,Number.isFinite(header)&&header>0?header*1000:[2000,5000,10000][attempt]||10000))}}
    const content = completion.choices[0]?.message?.content
    if (!content) throw new Error('AI generation returned no content')
    let json: unknown
    try { json = JSON.parse(content) } catch { throw new Error('AI response was not valid JSON') }
    const parsed = AIResponseSchema.safeParse(normalizeAIResponsePayload(json))
    if (!parsed.success) throw new Error(`AI response failed schema validation: ${parsed.error.issues.map(issue => issue.path.join('.')).join(',')}`)
    return { result: parsed.data, model: this.model, inputTokens: completion.usage?.prompt_tokens, outputTokens: completion.usage?.completion_tokens }
  }

  detectHandoffIntent(message: string) { return /human|agent|representative|real person|speak to|talk to someone/i.test(message) }
}
