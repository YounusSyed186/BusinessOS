type Rule = { rule_key?: unknown; category?: unknown }

export function hasStructuredResponseStyle(rules: Rule[]) {
  return rules.some(rule => rule.category === 'response_style' && String(rule.rule_key || '').startsWith('response_'))
}

export function customerNameRequest(rules: Rule[]) {
  if (!hasStructuredResponseStyle(rules)) return "Hello! I'd be happy to help. Before we continue, may I know your name?"
  return "Hi there! 👋\n\nI'd be happy to help. May I know your name before we continue?"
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
  if (!hasStructuredResponseStyle(rules)) return result.readyForConfirmation
    ? `Please confirm your appointment details: ${result.draft.requested_service_name}, ${result.draft.preferred_date} at ${result.draft.preferred_time} (${result.draft.timezone}), for ${result.draft.customer_name}. Requirement: ${result.draft.requirement_summary}. Should I confirm this appointment?`
    : `I have saved those details. ${missing.length ? `I still need: ${missing.join(', ')}.` : fallback}`
  if (!result.readyForConfirmation) return `Thanks—I’ve saved those details. 📋\n\n*Still needed*\n${missing.map(item => `• ${item.replaceAll('_', ' ')}`).join('\n') || `• ${fallback}`}\n\nPlease send the missing information when you're ready.`
  const draft = result.draft
  return `Please review your appointment details. 📅\n\n*Appointment summary*\n• Service: ${draft.requested_service_name}\n• Date: ${draft.preferred_date}\n• Time: ${draft.preferred_time} (${draft.timezone})\n• Name: ${draft.customer_name}\n• Requirement: ${draft.requirement_summary}\n\nWould you like me to confirm this appointment?`
}

export function appointmentConfirmationReply(rules: Rule[], result: Record<string, any>) {
  if (!hasStructuredResponseStyle(rules)) return `Your appointment is confirmed for ${result.appointment_date} at ${result.start_time} (${result.timezone}).`
  return `Your appointment is confirmed! ✅\n\n*Appointment details*\n• Date: ${result.appointment_date}\n• Time: ${result.start_time}\n• Timezone: ${result.timezone}`
}

export function appointmentErrorReply(rules: Rule[], message: string) {
  if (!hasStructuredResponseStyle(rules)) return message
  return `I couldn't complete that appointment update. ℹ️\n\n${message}\n\nWould you like to try different details?`
}

export function failureReply() {
  return "I’m sorry, but I’m having trouble preparing a response right now. ℹ️\n\nI’ll connect you with a team member who can help."
}
