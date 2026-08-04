export interface ConversationMessage { id: string; sender_type: string; content: string; created_at: string }
export interface BusinessAIContext {
  businessName: string
  description?: string
  phone?: string
  email?: string
  website?: string
  address?: string
  aiName: string
  aiTone: string
  responseStyle: string
}

export function buildDeduplicatedHistory(history: ConversationMessage[], current: ConversationMessage, limit: number) {
  const byId = new Map(history.map(message => [message.id, message]))
  byId.set(current.id, current)
  return Array.from(byId.values())
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
    .slice(-limit)
    .map(message => ({ role: message.sender_type === 'customer' ? 'user' as const : 'assistant' as const, content: message.content }))
}

export function compactBusinessContext(settings: Record<string, unknown>, profile: Record<string, unknown>): BusinessAIContext {
  const text = (value: unknown) => typeof value === 'string' && value.trim() ? value.trim() : undefined
  return {
    businessName: text(profile.business_name) || 'our business',
    description: text(profile.business_description), phone: text(profile.business_phone), email: text(profile.business_email),
    website: text(profile.website), address: text(profile.business_address), aiName: text(settings.ai_name) || 'Sarah',
    aiTone: text(settings.ai_personality) || 'Friendly, professional, and concise', responseStyle: text(settings.ai_response_style) || 'conversational',
  }
}

export function buildSystemPrompt(context: BusinessAIContext, knowledge: string): string {
  const facts = Object.entries(context).filter(([, value]) => value).map(([key, value]) => `${key}: ${value}`).join('\n')
  return `You are ${context.aiName}, the WhatsApp assistant for the business.\n\nBEHAVIOR\n- Be ${context.aiTone} and ${context.responseStyle}.\n- Use only confirmed business context and relevant knowledge for business-specific facts.\n- If facts are unavailable, say so and offer human help. Never invent prices, services, policies, or availability.\n- Ask one clear follow-up when needed.\n- Keep the customer reply under 80 words unless detail is requested.\n- Return valid JSON only.\n\nBUSINESS CONTEXT\n${facts}\n\nRELEVANT KNOWLEDGE\n${knowledge || 'No retrieved knowledge. Avoid unconfirmed business-specific claims.'}\n\nOUTPUT\n{"reply":"...","intent":"general|lead_inquiry|appointment_request|support|handoff_request","confidence":0.0,"should_handoff":false,"should_create_lead":false,"should_book_appointment":false,"collected_customer_data":{"name":"optional","email":"optional","phone":"optional"}}`
}
