type Rule = { rule_key?: unknown; category?: unknown }

const emojiByIntent: Record<string, string> = {
  general_enquiry: '💬',
  business_information: '🏢',
  service_enquiry: '🛠️',
  plan_enquiry: '💰',
  lead_capture: '✨',
  appointment_booking: '📅',
  appointment_change: '📅',
  human_handoff: '🤝',
  unknown: '💬',
}
const hasEmoji = (value: string) => Array.from(value).some(character => {
  const point = character.codePointAt(0) || 0
  return point >= 0x1f000 && point <= 0x1faff || point >= 0x2600 && point <= 0x27bf
})

export function hasStructuredResponseStyle(rules: Rule[]) {
  return rules.some(rule => rule.category === 'response_style' && String(rule.rule_key || '').startsWith('response_'))
}

export function customerNameRequest(rules: Rule[], assistantName?: string, businessName?: string) {
  const name = assistantName?.trim()
  const business = businessName?.trim()
  const identity = name ? `I'm ${name}` : "I'm your AI assistant"
  const introduction = business
    ? `${identity}, the AI assistant for ${business}. I'm here to answer questions about our services, plans, pricing, and appointments, and to connect you with our team when needed.`
    : `${identity}. I'm here to answer questions about services, plans, pricing, and appointments, and to connect you with the team when needed.`
  const gentleNamePrompt = 'Whenever you feel comfortable, you can share your name so I know how to address you.'
  if (!hasStructuredResponseStyle(rules)) return `Hello! ${introduction} ${gentleNamePrompt}`
  return `Hi there! 👋\n\n${introduction}\n\n${gentleNamePrompt}`
}

export function customerNameRequestSuffix(rules: Rule[]) {
  if (!hasStructuredResponseStyle(rules)) return 'I can address you by name anytime you choose to share it.'
  return 'I can address you by name anytime you choose to share it. ✨'
}

export function appendCustomerNameRequest(reply: string, rules: Rule[]) {
  return `${reply.trim()}\n\n${customerNameRequestSuffix(rules)}`
}

export function ensureResponseEmoji(reply: string, intent: string, rules: Rule[]) {
  if (!hasStructuredResponseStyle(rules) || hasEmoji(reply)) return reply
  return `${emojiByIntent[intent] || emojiByIntent.unknown} ${reply}`
}

export function isGreetingOnlyMessage(message: string) {
  return /^(?:hi|hello|hey|good\s+(?:morning|afternoon|evening)|namaste)[!.?\s]*$/i.test(message.trim())
}

export function appointmentAvailabilityReply(rules: Rule[], result: Record<string, any>) {
  if (!hasStructuredResponseStyle(rules)) return result.available
    ? `That time is available: ${result.date} from ${result.startTime} to ${result.endTime} (${result.timezone}). Would you like me to add it to your appointment details?`
    : `That time is unavailable because ${String(result.reason).toLowerCase()}. ${result.alternatives?.length ? `Available alternatives include ${result.alternatives.slice(0, 3).join(', ')}.` : 'I can pass your preferred time to a team member.'}`
  if (result.available) return `Great news! 📅\n\n*Available time*\n• Date: ${result.date}\n• Time: ${result.startTime}–${result.endTime}\n• Timezone: ${result.timezone}\n\nWould you like me to add this time to your appointment details?`
  const alternatives = result.alternatives?.length ? `\n\n*Available alternatives*\n${result.alternatives.slice(0, 3).map((item: string) => `• ${item}`).join('\n')}` : ''
  return `That time isn't available. 📅\n\n*Reason*\n${String(result.reason).toLowerCase()}.${alternatives}\n\nWould you like to choose another time?`
}

export function appointmentDraftReply(rules: Rule[], result: Record<string, any>, fallback: string) {
  const missing: string[] = result.missingInformation || []
  if (result.booked) {
    const summary = appointmentBookedReply(rules, result.appointment)
    return `${summary}\n• Service: ${result.appointment.requested_service_name || 'Service discussion'}`
  }
  if (!hasStructuredResponseStyle(rules)) return `I have saved those details. ${missing.length ? `I still need: ${missing.join(', ')}.` : fallback}`
  return `Thanks—I’ve saved those details. 📋\n\n*Still needed*\n${missing.map(item => `• ${item.replaceAll('_', ' ')}`).join('\n') || `• ${fallback}`}\n\nPlease send the missing information when you're ready.`
}

export function appointmentBookedReply(rules: Rule[], result: Record<string, any>) {
  if (!hasStructuredResponseStyle(rules)) return `Your appointment is booked for ${result.appointment_date} at ${result.start_time} (${result.timezone}).`
  return `Your appointment is booked! ✅\n\n*Appointment details*\n• Date: ${result.appointment_date}\n• Time: ${result.start_time}\n• Timezone: ${result.timezone}`
}

export function appointmentErrorReply(rules: Rule[], message: string) {
  if (!hasStructuredResponseStyle(rules)) return message
  return `I couldn't complete that appointment update. ℹ️\n\n${message}\n\nWould you like to try different details?`
}

export function failureReply() {
  return "I’m sorry, but I’m having trouble preparing a response right now. ℹ️\n\nI’ll connect you with a team member who can help."
}
