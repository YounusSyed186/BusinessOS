import { z } from 'zod'
import { createServiceSupabaseClient } from '@/lib/supabase/server'

const emailSchema = z.string().trim().email().max(320)
const emailPattern = /[A-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?(?:\.[A-Z0-9](?:[A-Z0-9-]{0,61}[A-Z0-9])?)+/i
const namePattern = new RegExp("^[\\p{L}\\p{M}][\\p{L}\\p{M}'’ .-]{0,79}$", 'u')
const correctionPattern = /\b(?:actually|correction|correct(?:ion)?|change|update|replace|instead|use)\b/i
const declinedNamePattern = /^(?:no|nope|skip|prefer not|i don'?t want|why do you need|rather not)\b/i
const nonNamePattern = /^(?:hello|hi|hey|yes|okay|ok|thanks|thank you|sure|website|app|email)$/i
const conversationalPhrasePattern = /\b(?:need|want|looking|interested|business|website|service|help|appointment|price|pricing|cost)\b/i

export interface ContactDetails {
  name?: string
  email?: string
  nameCorrection: boolean
  emailCorrection: boolean
  nameDeclined: boolean
}

export interface PersistedContact {
  name?: string
  email?: string
  updatedName: boolean
  updatedEmail: boolean
}

export function buildCustomerContactUpdate(
  existing: { name?: string | null; preferred_name?: string | null; email?: string | null },
  details: Partial<ContactDetails>,
) {
  const name = normalizeCustomerName(details.name)
  const email = normalizeCustomerEmail(details.email)
  const currentName = existing.preferred_name || existing.name
  const updateName = Boolean(name && (!currentName || details.nameCorrection))
  const updateEmail = Boolean(email && (!existing.email || details.emailCorrection))
  const values: Record<string, unknown> = {}
  if (updateName) Object.assign(values, { name, preferred_name: name, name_source: 'customer_provided', name_verified: true })
  if (updateEmail) values.email = email
  return { name, email, updateName, updateEmail, values }
}

function cleanName(value: string) {
  return value
    .replace(emailPattern, '')
    .split(/\s+(?:and|email(?:\s+(?:is|address))?|phone(?:\s+(?:is|number))?)\b/i)[0]
    .replace(/^[\s,:;-]+|[\s,:;.!-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeCustomerName(value: string | undefined) {
  if (!value) return undefined
  const name = cleanName(value)
  if (!name || !namePattern.test(name) || nonNamePattern.test(name) || conversationalPhrasePattern.test(name)) return undefined
  const words = name.split(/\s+/)
  if (words.length > 4 || words.some(word => word.length > 40)) return undefined
  return name
}

export function normalizeCustomerEmail(value: string | undefined) {
  if (!value) return undefined
  const parsed = emailSchema.safeParse(value.trim().toLowerCase().replace(/[),.;!?]+$/g, ''))
  return parsed.success ? parsed.data : undefined
}

export function extractCustomerContact(text: string, options: { awaitingName?: boolean } = {}): ContactDetails {
  const trimmed = text.trim()
  const emailMatch = trimmed.match(emailPattern)
  const email = normalizeCustomerEmail(emailMatch?.[0])
  const correction = correctionPattern.test(trimmed)
  const nameDeclined = declinedNamePattern.test(trimmed)
  let name: string | undefined

  if (!nameDeclined) {
    const explicit = trimmed.match(/(?:^|\b)(?:my name is|i am|i'm|this is|call me|name(?:\s+is)?|use)\s+(.+)/i)
    if (explicit) name = normalizeCustomerName(explicit[1])
    if (!name && options.awaitingName) name = normalizeCustomerName(trimmed)
  }

  return {
    name,
    email,
    nameCorrection: Boolean(name && correction),
    emailCorrection: Boolean(email && correction),
    nameDeclined,
  }
}

export function contactValueAppearsInMessage(value: string | undefined, message: string) {
  if (!value) return false
  return message.normalize('NFKC').toLocaleLowerCase().includes(value.normalize('NFKC').toLocaleLowerCase())
}

export async function persistCustomerContact(input: {
  customerId: string
  conversationId: string
  existing: { name?: string | null; preferred_name?: string | null; email?: string | null }
  details: Partial<ContactDetails>
}): Promise<PersistedContact> {
  const { name, email, updateName, updateEmail, values } = buildCustomerContactUpdate(input.existing, input.details)
  if (!updateName && !updateEmail) return { updatedName: false, updatedEmail: false }

  const supabase = await createServiceSupabaseClient()
  const { error } = await supabase.from('customers').update(values).eq('id', input.customerId)
  if (error) throw error
  if (updateName) {
    const { error: conversationError } = await supabase.from('conversations').update({ customer_name_collected_at: new Date().toISOString() }).eq('id', input.conversationId).eq('customer_id', input.customerId)
    if (conversationError) throw conversationError
  }
  return { name: updateName ? name : undefined, email: updateEmail ? email : undefined, updatedName: updateName, updatedEmail: updateEmail }
}
