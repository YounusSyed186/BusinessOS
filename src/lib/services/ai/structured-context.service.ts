import { createServiceSupabaseClient } from '@/lib/supabase/server'

const STRUCTURED_PATTERNS = /\b(name|called|address|located|location|phone|email|contact|hours?|open|closed|service|plan|package|price|pricing|cost|feature|appointment|book|availability|consultation|budget)\b/i
const KNOWLEDGE_PATTERNS = /\b(policy|policies|terms|methodology|method|technical|case stud|documentation|onboarding|how does|explain in detail|faq)\b/i

export function shouldSearchKnowledge(message: string) {
  if (STRUCTURED_PATTERNS.test(message)) return false
  return KNOWLEDGE_PATTERNS.test(message)
}

export async function loadAIContext(conversationId: string, customerId: string) {
  const supabase = await createServiceSupabaseClient()
  const [business, hours, closures, rules, customer, conversation, context, history] = await Promise.all([
    supabase.from('business_details').select('id,business_name,short_description,primary_email,primary_phone,website_url,city,state,country,timezone,consultation_enabled').maybeSingle(),
    supabase.from('business_hours').select('day_of_week,is_open,opens_at,closes_at').order('day_of_week'),
    supabase.from('business_closures').select('closure_date,title,is_full_day,opens_at,closes_at').gte('closure_date', new Date().toISOString().slice(0,10)).order('closure_date').limit(7),
    supabase.from('ai_rules').select('id,rule_key,instruction,category,priority,enforcement_level,always_apply').eq('is_active',true).eq('applies_to_ai_mode',true).order('priority'),
    supabase.from('customers').select('id,name,preferred_name,phone_number,email,name_verified').eq('id',customerId).single(),
    supabase.from('conversations').select('id,handling_mode,conversation_summary,detected_intent,customer_name_requested_at,customer_name_collected_at').eq('id',conversationId).single(),
    supabase.from('conversation_context').select('current_intent,collected_information,missing_information,unresolved_questions,appointment_draft').eq('conversation_id',conversationId).maybeSingle(),
    supabase.from('messages').select('id,sender_type,content,created_at').eq('conversation_id',conversationId).eq('is_intermediate',false).order('created_at',{ascending:false}).limit(20),
  ])
  const failed = [business,hours,closures,rules,customer,conversation,context,history].find(result=>result.error)
  if (failed?.error) throw new Error(`Structured AI context could not be loaded: ${failed.error.message}`)
  return { business:business.data, hours:hours.data||[], closures:closures.data||[], services:[], rules:rules.data||[], customer:customer.data, conversation:conversation.data, context:context.data, history:(history.data||[]).reverse() }
}

export async function requestCustomerName(conversationId: string) {
  const supabase = await createServiceSupabaseClient(); const now = new Date().toISOString()
  await Promise.all([
    supabase.from('conversations').update({customer_name_requested_at:now}).eq('id',conversationId).is('customer_name_requested_at',null),
    supabase.from('conversation_context').upsert({conversation_id:conversationId,collected_information:{name_collection:'requested'}},{onConflict:'conversation_id'}),
  ])
}

const declinedName = /^(no|nope|skip|prefer not|i don'?t want|why do you need|rather not)/i
const plausibleName = /^[A-Za-z][A-Za-z' -]{0,79}$/
export function extractCustomerName(text:string) {
  const value=text.trim().replace(/^(i am|i'm|my name is|this is)\s+/i,'').trim().replace(/[.!]$/,'')
  if (declinedName.test(value)) return {declined:true as const}
  if (!plausibleName.test(value) || /^(hello|hi|yes|okay|ok|thanks|thank you)$/i.test(value) || value.split(/\s+/).length>4) return null
  return {declined:false as const,value,needsConfirmation:value.length<2}
}

export async function saveCustomerName(customerId:string, conversationId:string, name:string) {
  const supabase=await createServiceSupabaseClient(); const now=new Date().toISOString()
  const {error}=await supabase.from('customers').update({name,preferred_name:name,name_source:'customer_provided',name_verified:true}).eq('id',customerId)
  if(error) throw error
  await supabase.from('conversations').update({customer_name_collected_at:now}).eq('id',conversationId)
}

export async function updateConversationContext(conversationId:string, messageId:string, intent:string, updates:Record<string,unknown>={}) {
  const supabase=await createServiceSupabaseClient()
  const {error}=await supabase.from('conversation_context').upsert({conversation_id:conversationId,current_intent:intent,last_processed_message_id:messageId,...updates},{onConflict:'conversation_id'})
  if(error) throw error
  await supabase.from('conversations').update({detected_intent:intent}).eq('id',conversationId)
}
