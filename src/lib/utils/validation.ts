import { z } from 'zod'

// Profile validation
export const updateProfileSchema = z.object({
  business_name: z.string().min(1, 'Business name is required').max(255),
  business_description: z.string().max(1000).nullable().optional(),
  business_phone: z.string().max(50).nullable().optional(),
  business_email: z.union([z.string().email('Invalid email'), z.literal(''), z.null()]).optional(),
  business_address: z.string().max(500).nullable().optional(),
  website: z.union([z.string().url('Invalid URL'), z.literal(''), z.null()]).optional(),
  timezone: z.string().max(100),
})

// Business settings validation
export const updateBusinessSettingsSchema = z.object({
  ai_enabled: z.boolean().optional(),
  ai_name: z.string().min(1).max(100).optional(),
  ai_personality: z.string().max(500).optional(),
  ai_language: z.string().max(100).optional(),
  ai_response_style: z.string().max(100).optional(),
  business_hours_enabled: z.boolean().optional(),
  business_hours_config: z.record(z.any()).optional(),
  auto_handoff_enabled: z.boolean().optional(),
  confidence_threshold: z.number().min(0).max(1).optional(),
})

// Customer validation
export const createCustomerSchema = z.object({
  phone_number: z.string().min(1, 'Phone number is required').max(50),
  name: z.string().max(255).optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  notes: z.string().max(1000).optional(),
  tags: z.array(z.string()).default([]),
})

export const updateCustomerSchema = z.object({
  name: z.string().max(255).optional(),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  notes: z.string().max(1000).optional(),
  tags: z.array(z.string()).optional(),
  lead_status: z.enum(['new', 'qualified', 'contacted', 'converted', 'lost']).optional(),
  lead_score: z.number().min(0).max(100).optional(),
})

// Conversation validation
export const createConversationSchema = z.object({
  customer_id: z.string().uuid(),
  channel: z.enum(['whatsapp', 'instagram', 'messenger', 'telegram', 'website']),
  provider: z.enum(['meta', 'twilio']),
  external_conversation_id: z.string().optional(),
})

// Message validation
export const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message content is required'),
  message_type: z.enum(['text', 'image', 'document', 'audio', 'video']).optional(),
  metadata: z.record(z.any()).optional(),
})

// Lead validation
export const createLeadSchema = z.object({
  customer_id: z.string().uuid(),
  conversation_id: z.string().uuid(),
  requirement: z.string().max(1000).optional(),
  budget: z.string().max(100).optional(),
  timeline: z.string().max(100).optional(),
  notes: z.string().max(1000).optional(),
})

export const updateLeadSchema = z.object({
  status: z.enum(['new', 'qualified', 'contacted', 'converted', 'lost']).optional(),
  requirement: z.string().max(1000).optional(),
  budget: z.string().max(100).optional(),
  timeline: z.string().max(100).optional(),
  score: z.number().min(0).max(100).optional(),
  notes: z.string().max(1000).optional(),
})

// Appointment validation
export const createAppointmentSchema = z.object({
  customer_id: z.string().uuid(),
  conversation_id: z.string().uuid(),
  title: z.string().min(1, 'Title is required').max(255),
  appointment_date: z.string().date(),
  start_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/, 'Invalid start time'),
  end_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/, 'Invalid end time'),
  notes: z.string().max(1000).optional(),
}).refine(data => data.start_time < data.end_time, {
  message: 'Start time must be before end time',
  path: ['start_time'],
})

export const updateAppointmentSchema = z.object({
  title: z.string().max(255).optional(),
  appointment_date: z.string().date().optional(),
  start_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/).optional(),
  end_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/).optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled', 'no_show']).optional(),
  notes: z.string().max(1000).optional(),
}).refine(data => !data.start_time || !data.end_time || data.start_time < data.end_time, {
  message: 'Start time must be before end time',
  path: ['start_time'],
})

// Knowledge document validation
export const createKnowledgeDocumentSchema = z.object({
  title: z.string().min(1, 'Title is required').max(255),
  source_type: z.enum(['pdf', 'document', 'text', 'faq', 'website', 'manual']),
  source_url: z.string().url('Invalid URL').optional().or(z.literal('')),
  content: z.string().optional(),
}).superRefine((data, context) => {
  if (['text', 'faq', 'manual'].includes(data.source_type) && !data.content?.trim()) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['content'], message: 'Text content is required' })
  }
  if (data.source_type === 'website' && !data.source_url) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['source_url'], message: 'Website URL is required' })
  }
})

// Integration validation
export const metaIntegrationConfigSchema = z.object({
  app_id: z.string().min(1, 'App ID is required'),
  app_secret: z.string().min(1, 'App Secret is required'),
  verify_token: z.string().min(1, 'Verify token is required'),
  access_token: z.string().min(1, 'Access token is required'),
  phone_number_id: z.string().min(1, 'Phone number ID is required'),
  waba_id: z.string().min(1, 'WABA ID is required'),
})

export const twilioIntegrationConfigSchema = z.object({
  account_sid: z.string().min(1, 'Account SID is required'),
  auth_token: z.string().min(1, 'Auth token is required'),
  whatsapp_number: z.string().min(1, 'WhatsApp number is required').transform(value => {
    const number = value.trim()
    return number.toLowerCase().startsWith('whatsapp:') ? `whatsapp:${number.slice(number.indexOf(':') + 1)}` : `whatsapp:${number}`
  }),
})

// Pagination validation
export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
})

// Search validation
export const conversationSearchSchema = z.object({
  search: z.string().optional(),
  status: z.string().optional(),
  handling_mode: z.string().optional(),
  channel: z.string().optional(),
  provider: z.string().optional(),
  ...paginationSchema.shape,
})

export const knowledgeSearchSchema = z.object({
  query: z.string().min(1, 'Query is required'),
  match_count: z.coerce.number().int().positive().max(20).default(5),
  match_threshold: z.coerce.number().min(0).max(1).default(0.7),
})
