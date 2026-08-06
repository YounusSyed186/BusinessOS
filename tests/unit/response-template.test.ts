import { appendCustomerNameRequest, appointmentBookedReply, appointmentDraftReply, customerNameRequest, ensureResponseEmoji, hasStructuredResponseStyle, isGreetingOnlyMessage } from '@/lib/services/ai/response-template.service'

const rules = [{ category: 'response_style', rule_key: 'response_adaptive_structure' }]

describe('deterministic AI response templates', () => {
  test('uses structured formatting only when an active formatting rule was loaded', () => {
    expect(hasStructuredResponseStyle(rules)).toBe(true)
    expect(hasStructuredResponseStyle([])).toBe(false)
    expect(customerNameRequest(rules, 'Ava', 'Acme')).toContain('👋')
    expect(customerNameRequest(rules, 'Ava', 'Acme')).toContain("I'm Ava, the AI assistant for Acme.")
    expect(customerNameRequest(rules, 'Ava', 'Acme')).toContain('services, plans, pricing, and appointments')
    expect(customerNameRequest([], 'Ava', 'Acme')).not.toContain('👋')
    expect(customerNameRequest([], 'Ava', 'Acme')).toContain('connect you with our team when needed')
  })

  test('answers first and appends one brief name request for substantive first messages', () => {
    const reply = appendCustomerNameRequest('Our plans start at ₹1,000.', rules)
    expect(reply).toContain('Our plans start at ₹1,000.')
    expect(reply).toContain('anytime you choose to share it')
    expect(reply).not.toContain('personal AI assistant')
  })

  test('recognizes greeting-only messages without treating questions as greetings', () => {
    expect(isGreetingOnlyMessage('Hey!')).toBe(true)
    expect(isGreetingOnlyMessage('Good morning')).toBe(true)
    expect(isGreetingOnlyMessage('Hi, what plans do you have?')).toBe(false)
  })

  test('guarantees one relevant emoji when the active style requests structured responses', () => {
    expect(ensureResponseEmoji('Our plans start at ₹1,000.', 'plan_enquiry', rules)).toBe('💰 Our plans start at ₹1,000.')
    expect(ensureResponseEmoji('💰 Our plans start at ₹1,000.', 'plan_enquiry', rules)).toBe('💰 Our plans start at ₹1,000.')
    expect(ensureResponseEmoji('Our plans start at ₹1,000.', 'plan_enquiry', [])).toBe('Our plans start at ₹1,000.')
  })

  test('formats an immediately booked appointment without requesting confirmation', () => {
    const reply = appointmentDraftReply(rules, { booked: true, missingInformation: [], appointment: { requested_service_name: 'SEO', appointment_date: '2026-08-08', start_time: '10:00', timezone: 'Asia/Kolkata' } }, '')
    expect(reply).toContain('*Appointment details*')
    expect(reply).toContain('• Service: SEO')
    expect(reply).not.toContain('?')
  })

  test('incomplete appointment drafts do not ask for email or confirmation', () => {
    const reply = appointmentDraftReply(rules, { booked: false, missingInformation: ['preferred_time'], draft: { requested_service_name: 'SEO' } }, '')
    expect(reply.toLowerCase()).not.toContain('email')
    expect(reply.toLowerCase()).not.toContain('confirmation')
    expect(reply.toLowerCase()).not.toContain('confirm')
    expect(reply).toContain('preferred time')
  })

  test('does not reopen a completed appointment booking', () => {
    const reply = appointmentBookedReply(rules, { appointment_date: '2026-08-08', start_time: '10:00', timezone: 'Asia/Kolkata' })
    expect(reply).toContain('✅')
    expect(reply).not.toContain('?')
  })
})
