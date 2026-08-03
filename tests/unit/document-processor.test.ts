jest.mock('cheerio', () => ({ load: jest.fn() }))
jest.mock('pdf-parse', () => jest.fn())
jest.mock('mammoth', () => ({ extractRawText: jest.fn() }))

import { DocumentProcessor } from '@/lib/services/knowledge/document-processor'

describe('DocumentProcessor', () => {
  it('chunks text without dropping content', () => {
    const chunks = DocumentProcessor.chunkText('First sentence. Second sentence. Third sentence.', 30, 5)
    expect(chunks.length).toBeGreaterThan(1)
    expect(chunks[0].index).toBe(0)
    expect(chunks.map(chunk => chunk.content).join(' ')).toContain('First sentence.')
  })

  it('returns no chunks for empty text', () => {
    expect(DocumentProcessor.chunkText('   ')).toEqual([])
  })

  it.each([
    'http://localhost/admin',
    'http://127.0.0.1/metadata',
    'http://169.254.169.254/latest/meta-data',
    'file:///etc/passwd',
  ])('blocks unsafe website ingestion targets: %s', async url => {
    await expect(DocumentProcessor.extractText('website', url)).rejects.toThrow()
  })
})
