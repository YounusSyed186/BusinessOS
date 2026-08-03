import { normalizeWhatsAppAddress } from '@/lib/services/whatsapp/twilio.provider'

describe('normalizeWhatsAppAddress', () => {
  it('adds the Twilio WhatsApp channel prefix to an E.164 number', () => {
    expect(normalizeWhatsAppAddress('+14155238886')).toBe('whatsapp:+14155238886')
  })

  it('preserves an existing WhatsApp channel prefix', () => {
    expect(normalizeWhatsAppAddress('whatsapp:+14155238886')).toBe('whatsapp:+14155238886')
  })

  it('normalizes a case-insensitive prefix and surrounding whitespace', () => {
    expect(normalizeWhatsAppAddress('  WhatsApp:+14155238886  ')).toBe('whatsapp:+14155238886')
  })
})
