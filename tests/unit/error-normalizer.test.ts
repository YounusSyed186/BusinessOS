import { errorMessage, normalizeError } from '@/lib/utils/error'

describe('normalizeError', () => {
  it('preserves Error fields and structured causes', () => {
    const cause = { code: 'PGRST123', message: 'Database rejected the row', details: 'bad vector', hint: 'check dimensions' }
    const error = new Error('Chunk insert failed', { cause })
    const normalized = normalizeError(error)
    expect(normalized.message).toBe('Chunk insert failed')
    expect(normalized.name).toBe('Error')
    expect(normalized.stack).toContain('Chunk insert failed')
    expect(normalized.cause).toMatchObject(cause)
  })

  it('preserves Supabase provider objects instead of stringifying them', () => {
    const providerError = { message: 'Bucket not found', statusCode: '404', error: 'not_found' }
    expect(normalizeError(providerError)).toMatchObject(providerError)
    expect(errorMessage('Upload failed', providerError)).toBe('Upload failed | Bucket not found')
  })
})
