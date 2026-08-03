const embedContent = jest.fn()
const getGenerativeModel = jest.fn(() => ({ embedContent }))

jest.mock('@google/generative-ai', () => ({
  GoogleGenerativeAI: jest.fn(() => ({ getGenerativeModel })),
}))

import {
  EMBEDDING_DIMENSION,
  EmbeddingService,
} from '@/lib/services/ai/embedding.service'

describe('EmbeddingService', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    process.env.GEMINI_API_KEY = 'test-gemini-key'
    process.env.GEMINI_EMBEDDING_MODEL = 'gemini-embedding-001'
  })

  it('requests vectors that match the Supabase embedding dimension', async () => {
    const values = Array(EMBEDDING_DIMENSION).fill(0.25)
    embedContent.mockResolvedValue({ embedding: { values } })

    const service = new EmbeddingService()
    await expect(service.generateEmbedding('Quarterly plan')).resolves.toBe(values)

    expect(getGenerativeModel).toHaveBeenCalledWith({
      model: 'gemini-embedding-001',
    })
    expect(embedContent).toHaveBeenCalledWith({
      content: {
        role: 'user',
        parts: [{ text: 'Quarterly plan' }],
      },
      outputDimensionality: EMBEDDING_DIMENSION,
    })
  })

  it('rejects a response with an unexpected dimension', async () => {
    embedContent.mockResolvedValue({
      embedding: { values: Array(3072).fill(0.25) },
    })

    const service = new EmbeddingService()

    await expect(service.generateEmbedding('Quarterly plan')).rejects.toThrow(
      'Embedding dimension mismatch: expected 768, received 3072'
    )
  })
})
