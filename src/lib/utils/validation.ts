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
  service_id: z.string().uuid().nullable().optional(),
  plan_id: z.string().uuid().nullable().optional(),
  customer_name: z.string().trim().min(1).max(255).optional(),
  customer_phone: z.string().trim().min(5).max(50).optional(),
  customer_email: z.union([z.string().email(), z.literal(''), z.null()]).optional(),
  appointment_type: z.enum(['consultation','discovery_call','project_discussion','support','follow_up','other']).default('consultation'),
  meeting_mode: z.enum(['online','phone','in_person']).default('online'),
  title: z.string().min(1, 'Title is required').max(255),
  appointment_date: z.string().date(),
  start_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/, 'Invalid start time'),
  end_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/, 'Invalid end time'),
  timezone: z.string().trim().min(1).max(100).optional(),
  requested_service_name: z.string().max(255).optional(),
  requirement_summary: z.string().trim().min(1).max(3000).optional(),
  customer_notes: z.string().max(2000).optional(),
  internal_notes: z.string().max(2000).optional(),
  chat_summary: z.string().max(6000).optional(),
  status: z.enum(['draft','pending','confirmed']).default('pending'),
}).refine(data => data.start_time < data.end_time, {
  message: 'Start time must be before end time',
  path: ['start_time'],
})

export const updateAppointmentSchema = z.object({
  title: z.string().max(255).optional(),
  appointment_date: z.string().date().optional(),
  start_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/).optional(),
  end_time: z.string().regex(/^\d{2}:\d{2}(?::\d{2})?$/).optional(),
  status: z.enum(['draft','pending','confirmed','rescheduled','completed','cancelled','no_show']).optional(),
  meeting_mode: z.enum(['online','phone','in_person']).optional(),
  assigned_employee_id: z.string().uuid().nullable().optional(),
  internal_notes: z.string().max(2000).nullable().optional(),
  requirement_summary: z.string().min(1).max(3000).optional(),
}).refine(data => !data.start_time || !data.end_time || data.start_time < data.end_time, {
  message: 'Start time must be before end time',
  path: ['start_time'],
})

const optionalText = (max = 1000) => z.union([z.string().max(max), z.null()]).optional()
const formBoolean = z.preprocess(value => value === true || value === 'true' || value === 'on', z.boolean())
export const businessDetailsSchema = z.object({
  business_name: z.string().trim().min(1).max(255), legal_name: optionalText(255), tagline: optionalText(255), short_description: optionalText(1000), full_description: optionalText(10000),
  primary_email: z.union([z.string().email(),z.literal(''),z.null()]).optional(), support_email: z.union([z.string().email(),z.literal(''),z.null()]).optional(), sales_email: z.union([z.string().email(),z.literal(''),z.null()]).optional(),
  primary_phone: optionalText(50), whatsapp_phone: optionalText(50), website_url: z.union([z.string().url(),z.literal(''),z.null()]).optional(), address_line_1: optionalText(255), address_line_2: optionalText(255), city: optionalText(100), state: optionalText(100), postal_code: optionalText(30), country: optionalText(100),
  timezone: z.string().min(1).max(100), service_areas: z.preprocess(v=>typeof v==='string'?v.split(',').map(x=>x.trim()).filter(Boolean):v,z.array(z.string().trim().min(1))).default([]), consultation_enabled: formBoolean, consultation_duration_minutes: z.coerce.number().int().positive().max(1440), consultation_mode: z.enum(['online','in_person','phone','multiple']), default_currency: z.string().length(3).transform(v=>v.toUpperCase()), accepting_new_clients: formBoolean, response_time_text: optionalText(255), minimum_project_budget: z.preprocess(v=>v===''?null:v,z.coerce.number().nonnegative().nullable().optional()),
  logo_url: optionalText(2000), favicon_url: optionalText(2000), linkedin_url: optionalText(2000), instagram_url: optionalText(2000), facebook_url: optionalText(2000), youtube_url: optionalText(2000), x_url: optionalText(2000),
})
export const serviceSchema = z.object({ name:z.string().trim().min(1).max(255), slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), short_description:optionalText(500), description:optionalText(5000), category:optionalText(100), status:z.enum(['draft','active','inactive','archived']).default('active'), is_featured:formBoolean.default(false), display_order:z.coerce.number().int().default(0) })
export const planSchema = z.object({ service_id:z.string().uuid(), name:z.string().trim().min(1).max(255), slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), subtitle:optionalText(255), description:optionalText(5000), recommended_for:optionalText(1000), price:z.preprocess(v=>v===''?null:v,z.coerce.number().nonnegative().nullable().optional()), currency:z.string().length(3).default('AUD'), price_type:z.enum(['fixed','starting_from','custom_quote','contact_for_price']).default('fixed'), billing_type:z.enum(['one_time','monthly','quarterly','yearly','custom']).default('one_time'), status:z.enum(['draft','active','inactive','archived']).default('active'), is_featured:formBoolean.default(false), is_best_seller:formBoolean.default(false), call_to_action:z.string().min(1).max(100).default('Enquire now'), display_order:z.coerce.number().int().default(0) })
export const planFeatureSchema = z.object({ plan_id:z.string().uuid(), title:z.string().trim().min(1).max(255), description:optionalText(2000), is_highlighted:formBoolean.default(false), display_order:z.coerce.number().int().default(0) })
export const aiRuleSchema = z.object({ name:z.string().trim().min(1).max(255), rule_key:z.string().regex(/^[a-z0-9_]+$/), description:optionalText(1000), instruction:z.string().trim().min(1).max(10000), category:z.enum(['general','identity','business_information','pricing','services','appointments','lead_capture','customer_data','handoff','safety','response_style']), priority:z.coerce.number().int().min(0), enforcement_level:z.enum(['advisory','normal','strict','mandatory']), is_active:formBoolean, applies_to_ai_mode:formBoolean.default(true), applies_during_human_takeover:formBoolean.default(false) })
export const businessHoursSchema=z.object({day_of_week:z.coerce.number().int().min(0).max(6),is_open:formBoolean,opens_at:z.string().nullable().optional(),closes_at:z.string().nullable().optional()}).refine(v=>!v.is_open||Boolean(v.opens_at&&v.closes_at&&v.opens_at<v.closes_at),{message:'Open days require valid opening and closing times'})
export const businessClosureSchema=z.object({closure_date:z.string().date(),title:z.string().min(1).max(255),description:optionalText(2000),is_full_day:formBoolean,opens_at:z.string().nullable().optional(),closes_at:z.string().nullable().optional()})

export const appointmentDraftSchema=z.object({
  service_id:z.string().uuid().optional(),plan_id:z.string().uuid().optional(),requested_service_name:z.string().trim().min(1).max(255).optional(),
  appointment_type:z.enum(['consultation','discovery_call','project_discussion','support','follow_up','other']).optional(),meeting_mode:z.enum(['online','phone','in_person']).optional(),
  preferred_date:z.string().trim().min(1).max(100).optional(),preferred_time:z.string().trim().min(1).max(50).optional(),timezone:z.string().trim().min(1).max(100).optional(),
  customer_email:z.string().email().optional(),requirement_summary:z.string().trim().min(1).max(3000).optional(),customer_notes:z.string().max(2000).optional(),
}).strict()
export const appointmentAvailabilityToolSchema=z.object({date:z.string().trim().min(1).max(100),time:z.string().trim().min(1).max(50),timezone:z.string().trim().min(1).max(100).optional(),duration_minutes:z.coerce.number().int().positive().max(480).optional()}).strict()
export const confirmAppointmentToolSchema=z.object({confirmed:z.literal(true)}).strict()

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
