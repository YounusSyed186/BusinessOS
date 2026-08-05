import { appointmentConfirmationReply, appointmentDraftReply, customerNameRequest, hasStructuredResponseStyle } from '@/lib/services/ai/response-template.service'

const rules = [{ category: 'response_style', rule_key: 'response_adaptive_structure' }]

describe('deterministic AI response templates', () => {
  test('uses structured formatting only when an active formatting rule was loaded', () => {
    expect(hasStructuredResponseStyle(rules)).toBe(true)
    expect(hasStructuredResponseStyle([])).toBe(false)
    expect(customerNameRequest(rules)).toContain('👋')
    expect(customerNameRequest([])).not.toContain('👋')
  })

  test('formats appointment review with WhatsApp headings and bullets', () => {
    const reply = appointmentDraftReply(rules, { readyForConfirmation: true, missingInformation: [], draft: { requested_service_name: 'SEO', preferred_date: '2026-08-08', preferred_time: '10:00', timezone: 'Asia/Kolkata', customer_name: 'Rahul', requirement_summary: 'Site audit' } }, '')
    expect(reply).toContain('*Appointment summary*')
    expect(reply).toContain('• Service: SEO')
    expect(reply).toContain('Would you like me to confirm')
  })

  test('does not reopen a completed appointment confirmation', () => {
    const reply = appointmentConfirmationReply(rules, { appointment_date: '2026-08-08', start_time: '10:00', timezone: 'Asia/Kolkata' })
    expect(reply).toContain('✅')
    expect(reply).not.toContain('?')
  })
})
