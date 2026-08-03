import { GoogleGenerativeAI, type EmbedContentRequest } from '@google/generative-ai'
import { errorMessage, normalizeError } from '@/lib/utils/error'

export const EMBEDDING_DIMENSION = 768

type DimensionalEmbedContentRequest = EmbedContentRequest & {
  outputDimensionality: number
}

export interface EmbeddingResult {
  embedding: number[]
  text: string
}

export class EmbeddingService {
  private genAI: GoogleGenerativeAI
  private model: any

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY is not configured')
    }

    this.genAI = new GoogleGenerativeAI(apiKey)
    const modelName = process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004'
    this.model = this.genAI.getGenerativeModel({ model: modelName })
  }

  /**
   * Generate embedding for a single text
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      // gemini-embedding-001 defaults to 3072 values. Keep the generated
      // vectors aligned with the vector(768) columns used by Supabase.
      const request: DimensionalEmbedContentRequest = {
        content: {
          role: 'user',
          parts: [{ text }],
        },
        outputDimensionality: EMBEDDING_DIMENSION,
      }
      const result = await this.model.embedContent(request)
      const embedding = result.embedding
      if (!Array.isArray(embedding.values) || embedding.values.length !== EMBEDDING_DIMENSION) {
        throw new Error(`Embedding dimension mismatch: expected ${EMBEDDING_DIMENSION}, received ${embedding.values?.length ?? 'unknown'}`)
      }
      return embedding.values
    } catch (error) {
      console.error('Error generating embedding:', normalizeError(error))
      throw new Error(errorMessage('Embedding generation failed', error), { cause: error })
    }
  }

  /**
   * Generate embeddings for multiple texts (batch)
   */
  async generateEmbeddings(texts: string[]): Promise<EmbeddingResult[]> {
    try {
      const results: EmbeddingResult[] = []
      
      // Process in batches to avoid rate limits
      const batchSize = 10
      for (let i = 0; i < texts.length; i += batchSize) {
        const batch = texts.slice(i, i + batchSize)
        const batchPromises = batch.map(async (text) => {
          const embedding = await this.generateEmbedding(text)
          return { embedding, text }
        })
        
        const batchResults = await Promise.all(batchPromises)
        results.push(...batchResults)
        
        // Add delay between batches to avoid rate limits
        if (i + batchSize < texts.length) {
          await new Promise(resolve => setTimeout(resolve, 1000))
        }
      }
      
      return results
    } catch (error) {
      console.error('Error generating embeddings:', normalizeError(error))
      throw new Error(errorMessage('Batch embedding generation failed', error), { cause: error })
    }
  }

  /**
   * Normalize embedding vector (for cosine similarity)
   */
  normalizeEmbedding(embedding: number[]): number[] {
    const magnitude = Math.sqrt(embedding.reduce((sum, val) => sum + val * val, 0))
    return embedding.map(val => val / magnitude)
  }
}
