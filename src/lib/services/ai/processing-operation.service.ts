import {createServiceSupabaseClient} from '@/lib/supabase/server'
import {IWhatsAppProvider} from '@/lib/services/whatsapp/provider.interface'

export type ProcessingStatus='thinking'|'searching_knowledge'|'checking_services'|'checking_plans'|'checking_business_details'|'checking_availability'|'preparing_appointment'|'creating_summary'|'contacting_integration'|'requesting_human'
export type ProcessingOperationType='ai_generation'|'knowledge_search'|'service_lookup'|'plan_lookup'|'business_details_lookup'|'appointment_availability'|'appointment_creation'|'summary_generation'|'integration_request'|'human_handoff'
const templates:Record<ProcessingStatus,string[]>={
 thinking:["I'm preparing an accurate response for you. Please give me a moment."],
 searching_knowledge:['Let me check the relevant information for you. Please give me a moment.',"I'm looking through our available information so I can give you an accurate answer."],
 checking_services:['Let me check our current services for you.'],checking_plans:["I'm reviewing our available plans and pricing. Please give me a moment."],
 checking_business_details:["I'm checking the relevant business information now. Please give me a moment."],checking_availability:['Let me check the available appointment times for you.'],
 preparing_appointment:["I'm preparing the appointment details for your confirmation."],creating_summary:["I'm preparing the details needed for your request."],
 contacting_integration:["I'm checking that with the connected service. Please give me a moment."],requesting_human:["I'm connecting you with a team member who can assist you further."],
}
const classifications:Array<[RegExp,ProcessingOperationType,ProcessingStatus]>=[
 [/\b(appointment|book|available time|slot|schedule)\b/i,'appointment_availability','checking_availability'],[/\b(plans?|packages?|pricing|price)\b/i,'plan_lookup','checking_plans'],[/\b(services?|offer)\b/i,'service_lookup','checking_services'],[/\b(hours?|address|location|contact|phone|email|business)\b/i,'business_details_lookup','checking_business_details'],
]
export function classifyProcessingOperation(message:string,usesKnowledge:boolean):{type:ProcessingOperationType;status:ProcessingStatus;mayBeSlow:boolean}{if(usesKnowledge)return{type:'knowledge_search',status:'searching_knowledge',mayBeSlow:true};for(const [pattern,type,status] of classifications)if(pattern.test(message))return{type,status,mayBeSlow:false};return{type:'ai_generation',status:'thinking',mayBeSlow:false}}
export function selectProcessingMessage(status:ProcessingStatus,operationId:string){const choices=templates[status];let hash=0;for(const char of operationId)hash=(hash*31+char.charCodeAt(0))>>>0;return choices[hash%choices.length]}

export async function raceProcessingWork<T>(work:Promise<T>,delayMs:number):Promise<{completed:true;value:T}|{completed:false}>{
 let timer:ReturnType<typeof setTimeout>|undefined
 const delayed=new Promise<{completed:false}>(resolve=>{timer=setTimeout(()=>resolve({completed:false}),delayMs)})
 const result=await Promise.race([work.then(value=>({completed:true as const,value})),delayed])
 if(result.completed&&timer)clearTimeout(timer)
 return result
}

export async function startProcessingOperation(input:{conversationId:string;customerId:string;inboundMessageId:string;operationType:ProcessingOperationType;metadata?:Record<string,unknown>}){
 const s=await createServiceSupabaseClient();const existing=await s.from('ai_processing_operations').select('*').eq('inbound_message_id',input.inboundMessageId).order('created_at',{ascending:false}).limit(1).maybeSingle();if(existing.data){if(existing.data.status==='failed'||existing.data.status==='timed_out')await s.from('ai_processing_operations').update({status:'processing',started_at:new Date().toISOString(),completed_at:null,error_message:null}).eq('id',existing.data.id);return{...existing.data,status:'processing'}}
 const {data,error}=await s.from('ai_processing_operations').insert({conversation_id:input.conversationId,customer_id:input.customerId,inbound_message_id:input.inboundMessageId,operation_type:input.operationType,status:'processing',started_at:new Date().toISOString(),metadata:input.metadata||{}}).select().single()
 if(error){const retry=await s.from('ai_processing_operations').select('*').eq('inbound_message_id',input.inboundMessageId).in('status',['pending','processing']).maybeSingle();if(retry.data)return retry.data;throw error}return data
}
export async function sendIntermediateMessage(input:{operationId:string;conversationId:string;customerId:string;inboundMessageId:string;providerName:string;provider:IWhatsAppProvider;to:string;status:ProcessingStatus}){
 const s=await createServiceSupabaseClient();const {data:operation}=await s.from('ai_processing_operations').select('status,intermediate_message_id').eq('id',input.operationId).single();if(!operation||operation.status!=='processing'||operation.intermediate_message_id)return null
 const content=selectProcessingMessage(input.status,input.operationId)
 const {data:stored,error}=await s.from('messages').insert({conversation_id:input.conversationId,customer_id:input.customerId,direction:'outbound',sender_type:'ai',message_type:'text',content,provider:input.providerName,metadata:{processing_status:input.status},message_status:'processing',operation_id:input.operationId,is_intermediate:true,related_message_id:input.inboundMessageId}).select().single();if(error)throw error
 const claimed=await s.from('ai_processing_operations').update({intermediate_message_id:stored.id}).eq('id',input.operationId).is('intermediate_message_id',null).eq('status','processing').select('id').maybeSingle()
 if(!claimed.data){await s.from('messages').update({message_status:'cancelled'}).eq('id',stored.id);return null}
 const delivery=await input.provider.sendMessage({to:input.to,content,messageType:'text'})
 if(!delivery.success||!delivery.externalId){await s.from('messages').update({message_status:'failed',metadata:{processing_status:input.status,delivery_error:true}}).eq('id',stored.id);return null}
 await s.from('messages').update({external_message_id:delivery.externalId}).eq('id',stored.id);return stored.id as string
}
export async function completeProcessingOperation(operationId:string,finalMessageId?:string){const s=await createServiceSupabaseClient();const now=new Date();const {data}=await s.from('ai_processing_operations').select('started_at,intermediate_message_id').eq('id',operationId).single();await s.from('ai_processing_operations').update({status:'completed',final_message_id:finalMessageId||null,completed_at:now.toISOString(),duration_ms:data?.started_at?now.getTime()-Date.parse(data.started_at):null}).eq('id',operationId);if(data?.intermediate_message_id)await s.from('messages').update({message_status:'completed'}).eq('id',data.intermediate_message_id)}
export async function failProcessingOperation(operationId:string,error:unknown){const s=await createServiceSupabaseClient();const now=new Date();const {data}=await s.from('ai_processing_operations').select('started_at,intermediate_message_id').eq('id',operationId).single();await s.from('ai_processing_operations').update({status:'failed',completed_at:now.toISOString(),duration_ms:data?.started_at?now.getTime()-Date.parse(data.started_at):null,error_message:error instanceof Error?error.message.slice(0,500):'Processing failed'}).eq('id',operationId);if(data?.intermediate_message_id)await s.from('messages').update({message_status:'failed'}).eq('id',data.intermediate_message_id)}
