import { v4 as uuidv4 } from 'uuid'

export function generateUUID(): string {
  return uuidv4()
}

export function formatPhoneNumber(phone: string): string {
  // Remove all non-digit characters except +
  const cleaned = phone.replace(/[^\d+]/g, '')
  
  // If it doesn't start with +, add it
  if (!cleaned.startsWith('+')) {
    return '+' + cleaned
  }
  
  return cleaned
}

export function normalizePhoneNumber(phone: string): string {
  // Remove + and any non-digit characters
  return phone.replace(/[^\d]/g, '')
}

export function formatDate(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toISOString()
}

export function formatTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return d.toISOString()
}

export function getCurrentTimestamp(): string {
  return new Date().toISOString()
}

export function calculateLeadScore(
  hasName: boolean,
  hasEmail: boolean,
  hasRequirement: boolean,
  hasBudget: boolean,
  hasTimeline: boolean
): number {
  let score = 0
  
  if (hasName) score += 20
  if (hasEmail) score += 20
  if (hasRequirement) score += 25
  if (hasBudget) score += 20
  if (hasTimeline) score += 15
  
  return Math.min(score, 100)
}

export function detectLeadIntent(message: string): boolean {
  const leadKeywords = [
    'interested',
    'looking for',
    'need',
    'want',
    'budget',
    'price',
    'cost',
    'pricing',
    'quote',
    'purchase',
    'buy',
    'order',
    'service',
    'product',
    'solution',
    'help me',
    'can you',
    'do you offer',
    'available',
  ]
  
  const lowerMessage = message.toLowerCase()
  return leadKeywords.some(keyword => lowerMessage.includes(keyword))
}

export function detectAppointmentIntent(message: string): boolean {
  const appointmentKeywords = [
    'appointment',
    'schedule',
    'book',
    'meeting',
    'call',
    'visit',
    'demo',
    'consultation',
    'when are you available',
    'available',
    'time slot',
    'calendar',
  ]
  
  const lowerMessage = message.toLowerCase()
  return appointmentKeywords.some(keyword => lowerMessage.includes(keyword))
}

export function detectHandoffIntent(message: string): boolean {
  const handoffKeywords = [
    'human',
    'agent',
    'person',
    'someone',
    'representative',
    'talk to someone',
    'speak to',
    'connect me',
    'real person',
    'not a bot',
    'customer service',
    'support team',
  ]
  
  const lowerMessage = message.toLowerCase()
  return handoffKeywords.some(keyword => lowerMessage.includes(keyword))
}

export function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text
  return text.substring(0, maxLength) + '...'
}

export function extractPhoneFromWhatsApp(phone: string): string {
  // WhatsApp numbers come in format like "whatsapp:+1234567890"
  if (phone.startsWith('whatsapp:')) {
    return phone.substring(9)
  }
  return phone
}

export function addWhatsAppPrefix(phone: string): string {
  if (!phone.startsWith('whatsapp:')) {
    return `whatsapp:${phone}`
  }
  return phone
}

export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export function retryWithBackoff<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  return fn().catch(async (error) => {
    if (maxRetries <= 0) {
      throw error
    }
    
    await sleep(baseDelay)
    return retryWithBackoff(fn, maxRetries - 1, baseDelay * 2)
  })
}