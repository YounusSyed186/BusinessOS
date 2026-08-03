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

export type AppointmentStatus = 'scheduled' | 'completed' | 'cancelled' | 'no_show'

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
  appointment_date: string
  start_time: string
  end_time: string
  status: AppointmentStatus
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
