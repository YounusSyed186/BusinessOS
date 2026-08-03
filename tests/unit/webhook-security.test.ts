import { createHmac } from 'crypto'
import { isValidMetaSignature } from '@/lib/webhook-security'

describe('Meta webhook signatures', () => {
  it('accepts the matching HMAC and rejects altered signatures', () => {
    const body = '{"message":"hello"}'
    const secret = 'test-secret'
    const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
    expect(isValidMetaSignature(body, signature, secret)).toBe(true)
    expect(isValidMetaSignature(`${body}x`, signature, secret)).toBe(false)
  })
})
