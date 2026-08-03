/** @jest-environment node */

const mockProcessDocument = jest.fn()
const mockGetUser = jest.fn()
const mockUpload = jest.fn()
const mockInsertSingle = jest.fn()
const mockUpdateFinal = jest.fn()

jest.mock('@/lib/supabase/server', () => ({
  createServerSupabaseClient: jest.fn(async () => ({
    auth: { getUser: mockGetUser },
  })),
  createServiceSupabaseClient: jest.fn(async () => ({
    storage: {
      from: () => ({ upload: mockUpload }),
    },
    from: () => ({
      insert: () => ({
        select: () => ({ single: mockInsertSingle }),
      }),
      update: () => ({
        eq: () => ({ eq: mockUpdateFinal }),
      }),
    }),
  })),
}))

jest.mock('@/lib/services/ai/orchestrator.service', () => ({
  AIOrchestrator: jest.fn().mockImplementation(() => ({ processDocument: mockProcessDocument })),
}))

import { POST } from '@/app/api/knowledge/route'

describe('POST /api/knowledge', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null })
    mockInsertSingle.mockResolvedValue({
      data: { id: 'doc-1', status: 'processing', file_path: null },
      error: null,
    })
    mockUpload.mockResolvedValue({ error: null })
    mockUpdateFinal.mockResolvedValue({ error: null })
    mockProcessDocument.mockResolvedValue(undefined)
  })

  it.each([
    ['plain text', { title: 'Guide', source_type: 'text', content: 'Useful business facts.' }],
    ['website', { title: 'Website', source_type: 'website', source_url: 'https://example.com' }],
  ])('returns 201 only after successful %s processing', async (_name, body) => {
    const response = await POST(new Request('http://localhost/api/knowledge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }))
    const payload = await response.json()
    expect(response.status).toBe(201)
    expect(payload).toMatchObject({ success: true, data: { status: 'completed' } })
    expect(mockProcessDocument).toHaveBeenCalledTimes(1)
  })

  it('archives and processes a PDF upload before returning 201', async () => {
    const form = new FormData()
    form.set('title', 'PDF guide')
    form.set('source_type', 'pdf')
    form.set('file', new File(['PDF content'], 'guide.pdf', { type: 'application/pdf' }))
    const response = await POST(new Request('http://localhost/api/knowledge', { method: 'POST', body: form }))
    expect(response.status).toBe(201)
    expect(mockUpload).toHaveBeenCalledTimes(1)
    expect(mockProcessDocument).toHaveBeenCalledTimes(1)
  })

  it('returns structured 500 details and marks the record failed', async () => {
    mockProcessDocument.mockRejectedValue({
      message: 'vector must have 768 dimensions',
      code: '22000',
      details: 'received 3072 dimensions',
      hint: 'configure outputDimensionality',
    })
    const response = await POST(new Request('http://localhost/api/knowledge', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ title: 'Guide', source_type: 'text', content: 'Useful business facts.' }),
    }))
    const payload = await response.json()
    expect(response.status).toBe(500)
    expect(payload).toMatchObject({
      success: false,
      error: 'vector must have 768 dimensions',
      details: {
        code: '22000',
        details: 'received 3072 dimensions',
        hint: 'configure outputDimensionality',
      },
    })
    expect(mockUpdateFinal).toHaveBeenCalled()
  })
})
