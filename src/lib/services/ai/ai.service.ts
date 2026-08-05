import Groq from 'groq-sdk'
import { z } from 'zod'
import { getAIPipelineConfig } from './pipeline-config'
import { withTimeout } from './pipeline-timing'

export const AIResponseSchema = z.object({
  reply: z.string().trim().min(1), intent: z.enum(['general_enquiry','business_information','service_enquiry','plan_enquiry','lead_capture','appointment_booking','appointment_change','human_handoff','unknown']).default('unknown'), confidence: z.number().min(0).max(1).default(0.5),
  should_handoff: z.boolean().default(false), should_create_lead: z.boolean().default(false), should_book_appointment: z.boolean().default(false),
  collected_customer_data: z.object({ name: z.string().optional(), email: z.string().optional(), phone: z.string().optional() }).default({}),
  customerName: z.object({ detected:z.boolean(), value:z.string().optional(), needsConfirmation:z.boolean().optional() }).optional(),
  contextUpdates: z.object({ collectedInformation:z.record(z.unknown()).optional(), missingInformation:z.array(z.string()).optional(), unresolvedQuestions:z.array(z.string()).optional() }).optional(),
  requestedTool: z.object({ name:z.enum(['getBusinessDetails','getBusinessHours','getActiveServices','getServiceDetails','getServicePlans','getPlanDetails','comparePlans','getCustomerContext','updateCustomerName','getAppointmentAvailability','createAppointmentDraft','confirmAppointment','updateConversationContext','searchKnowledge','createLead','requestHumanHandoff']), arguments:z.record(z.unknown()) }).optional(),
  sourcesUsed: z.array(z.enum(['conversation','customer','business_details','business_hours','services','plans','appointments','knowledge'])).default([]),
})
export type AIResponse = z.infer<typeof AIResponseSchema>
export interface AIGeneration { result: AIResponse; model: string; inputTokens?: number; outputTokens?: number }

export class AIService {
  private readonly groq: Groq
  readonly model: string

  constructor() {
    const apiKey = process.env.GROQ_API_KEY
    if (!apiKey) throw new Error('GROQ_API_KEY is not configured')
    this.groq = new Groq({ apiKey })
    this.model = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile'
  }

  async generateResponse(systemPrompt: string, conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>): Promise<AIGeneration> {
    const config = getAIPipelineConfig()
    const completion = await withTimeout(this.groq.chat.completions.create({
      messages: [{ role: 'system', content: systemPrompt }, ...conversationHistory], model: this.model,
      temperature: 0.2, max_tokens: config.AI_MAX_OUTPUT_TOKENS, response_format: { type: 'json_object' },
    }), config.AI_GENERATION_TIMEOUT_MS, 'AI generation')
    const content = completion.choices[0]?.message?.content
    if (!content) throw new Error('AI generation returned no content')
    let json: unknown
    try { json = JSON.parse(content) } catch { throw new Error('AI response was not valid JSON') }
    const parsed = AIResponseSchema.safeParse(json)
    if (!parsed.success) throw new Error(`AI response failed schema validation: ${parsed.error.issues.map(issue => issue.path.join('.')).join(',')}`)
    return { result: parsed.data, model: this.model, inputTokens: completion.usage?.prompt_tokens, outputTokens: completion.usage?.completion_tokens }
  }

  detectHandoffIntent(message: string) { return /human|agent|representative|real person|speak to|talk to someone/i.test(message) }
}
