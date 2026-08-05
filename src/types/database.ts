export type LeadStatus = 'new' | 'qualified' | 'contacted' | 'converted' | 'lost'

export type Channel = 'whatsapp' | 'instagram' | 'messenger' | 'telegram' | 'website'

export type Provider = 'meta' | 'twilio'

export type ConversationStatus = 'open' | 'pending' | 'resolved' | 'closed'

export type HandlingMode = 'ai' | 'human'

export type MessageDirection = 'inbound' | 'outbound'

export type SenderType = 'customer' | 'ai' | 'human' | 'system'

export type MessageType = 'text' | 'image' | 'document' | 'audio' | 'video' | 'location' | 'contact'

export type ActivityType = 
  | 'conversation_created'
  | 'ai_started'
  | 'ai_stopped'
  | 'human_takeover'
  | 'assigned_to_ai'
  | 'assigned_to_human'
  | 'message_received'
  | 'message_sent'
  | 'lead_created'
  | 'lead_updated'
  | 'appointment_created'
  | 'appointment_updated'
  | 'customer_updated'
  | 'integration_connected'
  | 'integration_disconnected'
  | 'conversation_resolved'
  | 'conversation_reopened'

export type ActorType = 'ai' | 'human' | 'employee' | 'system' | 'customer'

export type EmployeeRole = 'admin' | 'staff'
export type EmployeeStatus = 'invited' | 'active' | 'disabled'

export interface Employee {
  id: string
  user_id?: string
  email: string
  display_name?: string
  role: EmployeeRole
  status: EmployeeStatus
  invited_by?: string
  invited_at: string
  last_seen_at?: string
  created_at: string
  updated_at: string
}

export type SourceType = 'pdf' | 'document' | 'text' | 'faq' | 'website' | 'manual'

export type DocumentStatus = 'processing' | 'completed' | 'failed'

export type AppointmentStatus = 'draft' | 'pending' | 'confirmed' | 'rescheduled' | 'completed' | 'cancelled' | 'no_show'
export type RecordStatus = 'draft' | 'active' | 'inactive' | 'archived'
export type AIIntent = 'general_enquiry' | 'business_information' | 'service_enquiry' | 'plan_enquiry' | 'lead_capture' | 'appointment_booking' | 'appointment_change' | 'human_handoff' | 'unknown'

export interface Profile {
  id: string
  business_name: string
  business_description?: string
  business_phone?: string
  business_email?: string
  business_address?: string
  website?: string
  timezone: string
  created_at: string
  updated_at: string
}

export interface BusinessSettings {
  id: string
  ai_enabled: boolean
  ai_name: string
  ai_personality: string
  ai_language: string
  ai_response_style: string
  business_hours_enabled: boolean
  business_hours_config: Record<string, any>
  auto_handoff_enabled: boolean
  confidence_threshold: number
  created_at: string
  updated_at: string
}

export interface Customer {
  id: string
  phone_number: string
  name?: string
  preferred_name?: string
  name_source?: 'customer_provided' | 'employee_entered' | 'provider_profile'
  name_verified: boolean
  email?: string
  notes?: string
  tags: string[]
  lead_status: LeadStatus
  lead_score: number
  created_at: string
  updated_at: string
}

export interface Conversation {
  id: string
  customer_id: string
  channel: Channel
  provider: Provider
  external_conversation_id?: string
  status: ConversationStatus
  handling_mode: HandlingMode
  human_takeover_until?: string
  assigned_agent?: string
  conversation_summary?: string
  detected_intent?: string
  context_version: number
  customer_name_requested_at?: string
  customer_name_collected_at?: string
  last_message_at?: string
  created_at: string
  updated_at: string
}

export interface Message {
  id: string
  conversation_id: string
  customer_id: string
  direction: MessageDirection
  sender_type: SenderType
  message_type: MessageType
  content: string
  external_message_id?: string
  provider: Provider
  metadata: Record<string, any>
  message_status: 'processing' | 'completed' | 'failed' | 'cancelled'
  operation_id?: string
  is_intermediate: boolean
  related_message_id?: string
  created_at: string
}

export interface ConversationActivity {
  id: string
  conversation_id: string
  actor_user_id?: string
  activity_type: ActivityType
  description: string
  actor_type: ActorType
  metadata: Record<string, any>
  created_at: string
}

export interface KnowledgeDocument {
  id: string
  title: string
  source_type: SourceType
  source_url?: string
  file_path?: string
  status: DocumentStatus
  error_message?: string
  created_at: string
  updated_at: string
}

export interface KnowledgeChunk {
  id: string
  document_id: string
  content: string
  embedding: number[]
  metadata: Record<string, any>
  chunk_index: number
  created_at: string
}

export interface Lead {
  id: string
  customer_id: string
  conversation_id: string
  status: LeadStatus
  source: string
  requirement?: string
  budget?: string
  timeline?: string
  score: number
  notes?: string
  created_at: string
  updated_at: string
}

export interface Appointment {
  id: string
  customer_id: string
  conversation_id: string
  title: string
  service_id?: string
  plan_id?: string
  customer_name: string
  customer_phone: string
  customer_email?: string
  appointment_type: 'consultation' | 'discovery_call' | 'project_discussion' | 'support' | 'follow_up' | 'other'
  meeting_mode: 'online' | 'phone' | 'in_person'
  requested_service_name?: string
  requirement_summary: string
  appointment_date: string
  start_time: string
  end_time: string
  status: AppointmentStatus
  timezone: string
  chat_summary?: string
  internal_notes?: string
  assigned_employee_id?: string
  notes?: string
  created_at: string
  updated_at: string
}

export interface Integration {
  id: string
  provider: Provider
  is_enabled: boolean
  is_connected: boolean
  credentials: Record<string, any>
  config: Record<string, any>
  created_at: string
  updated_at: string
}

export interface BusinessDetails { id: string; business_name: string; legal_name?: string; tagline?: string; short_description?: string; full_description?: string; primary_email?: string; support_email?: string; sales_email?: string; primary_phone?: string; whatsapp_phone?: string; website_url?: string; address_line_1?: string; address_line_2?: string; city?: string; state?: string; postal_code?: string; country?: string; timezone: string; service_areas: string[]; consultation_enabled: boolean; consultation_duration_minutes: number; consultation_mode: 'online'|'in_person'|'phone'|'multiple'; default_currency: string; accepting_new_clients: boolean; response_time_text?: string; minimum_project_budget?: number }
export interface Service { id: string; name: string; slug: string; short_description?: string; description?: string; category?: string; status: RecordStatus; is_featured: boolean; display_order: number; plans?: ServicePlan[] }
export interface ServicePlan { id: string; service_id: string; name: string; slug: string; subtitle?: string; description?: string; recommended_for?: string; price?: number; currency: string; price_type: 'fixed'|'starting_from'|'custom_quote'|'contact_for_price'; billing_type: 'one_time'|'monthly'|'quarterly'|'yearly'|'custom'; status: RecordStatus; features?: PlanFeature[] }
export interface PlanFeature { id: string; plan_id: string; title: string; description?: string; is_highlighted: boolean; display_order: number }
export interface AIRule { id: string; name: string; rule_key: string; instruction: string; category: string; priority: number; enforcement_level: 'advisory'|'normal'|'strict'|'mandatory'; is_active: boolean }
export interface AIProcessingOperation { id:string; conversation_id:string; customer_id:string; inbound_message_id:string; intermediate_message_id?:string; final_message_id?:string; operation_type:'ai_generation'|'knowledge_search'|'service_lookup'|'plan_lookup'|'business_details_lookup'|'appointment_availability'|'appointment_creation'|'summary_generation'|'integration_request'|'human_handoff'; status:'pending'|'processing'|'completed'|'failed'|'cancelled'|'timed_out'; started_at?:string; completed_at?:string; duration_ms?:number; error_message?:string; metadata:Record<string,unknown>; created_at:string }
