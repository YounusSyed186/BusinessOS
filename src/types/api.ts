import { Profile, BusinessSettings, Customer, Conversation, Message, ConversationActivity, KnowledgeDocument, KnowledgeChunk, Lead, Appointment, Integration } from './database'

export interface ApiResponse<T> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginatedResponse<T> {
  data: T[]
  total: number
  page: number
  limit: number
  totalPages: number
}

export interface CreateConversationRequest {
  customer_id: string
  channel: 'whatsapp' | 'instagram' | 'messenger' | 'telegram' | 'website'
  provider: 'meta' | 'twilio'
  external_conversation_id?: string
}

export interface SendMessageRequest {
  content: string
  message_type?: 'text' | 'image' | 'document' | 'audio' | 'video'
  metadata?: Record<string, any>
}

export interface CreateCustomerRequest {
  phone_number: string
  name?: string
  email?: string
  notes?: string
  tags?: string[]
}

export interface UpdateCustomerRequest {
  name?: string
  email?: string
  notes?: string
  tags?: string[]
  lead_status?: 'new' | 'qualified' | 'contacted' | 'converted' | 'lost'
  lead_score?: number
}

export interface CreateLeadRequest {
  customer_id: string
  conversation_id: string
  requirement?: string
  budget?: string
  timeline?: string
  notes?: string
}

export interface UpdateLeadRequest {
  status?: 'new' | 'qualified' | 'contacted' | 'converted' | 'lost'
  requirement?: string
  budget?: string
  timeline?: string
  score?: number
  notes?: string
}

export interface CreateAppointmentRequest {
  customer_id: string
  conversation_id: string
  title: string
  appointment_date: string
  start_time: string
  end_time: string
  notes?: string
}

export interface UpdateAppointmentRequest {
  title?: string
  appointment_date?: string
  start_time?: string
  end_time?: string
  status?: 'scheduled' | 'completed' | 'cancelled' | 'no_show'
  notes?: string
}

export interface UpdateBusinessSettingsRequest {
  ai_enabled?: boolean
  ai_name?: string
  ai_personality?: string
  ai_language?: string
  ai_response_style?: string
  business_hours_enabled?: boolean
  business_hours_config?: Record<string, any>
  auto_handoff_enabled?: boolean
  confidence_threshold?: number
}

export interface UpdateProfileRequest {
  business_name?: string
  business_description?: string
  business_phone?: string
  business_email?: string
  business_address?: string
  website?: string
  timezone?: string
}

export interface ConversationFilters {
  status?: string
  handling_mode?: string
  channel?: string
  provider?: string
  search?: string
  page?: number
  limit?: number
}

export interface KnowledgeSearchRequest {
  query: string
  match_count?: number
  match_threshold?: number
}

export interface MetaIntegrationConfig {
  app_id: string
  app_secret: string
  verify_token: string
  access_token: string
  phone_number_id: string
  waba_id: string
}

export interface TwilioIntegrationConfig {
  account_sid: string
  auth_token: string
  whatsapp_number: string
}

export interface AIResponse {
  reply: string
  intent: string
  confidence: number
  should_handoff: boolean
  should_create_lead: boolean
  should_book_appointment: boolean
  collected_customer_data: {
    name?: string
    email?: string
    phone?: string
  }
}

export interface WebhookMetaMessage {
  from: string
  id: string
  timestamp: string
  type: string
  text?: {
    body: string
  }
  image?: {
    id: string
    mime_type: string
    link?: string
  }
  document?: {
    id: string
    mime_type: string
    link?: string
    filename?: string
  }
  audio?: {
    id: string
    mime_type: string
    link?: string
  }
  video?: {
    id: string
    mime_type: string
    link?: string
  }
}

export interface WebhookTwilioMessage {
  From: string
  To: string
  Body: string
  MessageSid: string
  NumMedia: string
  MediaUrl0?: string
  MediaContentType0?: string
}