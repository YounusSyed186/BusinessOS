import { createAppointmentSchema, createKnowledgeDocumentSchema, paginationSchema, updateProfileSchema } from '@/lib/utils/validation'

describe('request validation', () => {
  it('accepts database-compatible appointment dates and times', () => {
    expect(createAppointmentSchema.parse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      conversation_id: '22222222-2222-4222-8222-222222222222',
      title: 'Demo',
      appointment_date: '2026-08-01',
      start_time: '10:00',
      end_time: '11:00',
    })).toBeTruthy()
  })

  it('rejects reversed appointment times', () => {
    expect(() => createAppointmentSchema.parse({
      customer_id: '11111111-1111-4111-8111-111111111111',
      conversation_id: '22222222-2222-4222-8222-222222222222',
      title: 'Demo',
      appointment_date: '2026-08-01',
      start_time: '12:00',
      end_time: '11:00',
    })).toThrow()
  })

  it('bounds pagination and validates profile fields', () => {
    expect(paginationSchema.parse({ page: '2', limit: '25' })).toEqual({ page: 2, limit: 25 })
    expect(() => paginationSchema.parse({ limit: '101' })).toThrow()
    expect(() => updateProfileSchema.parse({ business_name: '', timezone: 'UTC' })).toThrow()
    expect(updateProfileSchema.parse({
      business_name: 'DigiFlash',
      timezone: 'UTC',
      business_email: null,
      business_phone: null,
      website: null,
      business_address: null,
      business_description: null,
    })).toBeTruthy()
  })

  it('requires the appropriate knowledge source input', () => {
    expect(() => createKnowledgeDocumentSchema.parse({ title: 'Guide', source_type: 'text', content: '' })).toThrow()
    expect(() => createKnowledgeDocumentSchema.parse({ title: 'Site', source_type: 'website' })).toThrow()
    expect(createKnowledgeDocumentSchema.parse({ title: 'Guide', source_type: 'text', content: 'Useful facts' })).toBeTruthy()
  })
})
