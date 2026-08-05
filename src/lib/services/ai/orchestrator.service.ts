import { z } from 'zod'
import { AIService, AIResponse } from './ai.service'
import { EmbeddingService } from './embedding.service'
import { DocumentProcessor } from '../knowledge/document-processor'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { logger } from '@/lib/utils/logger'
import { errorMessage, normalizeError } from '@/lib/utils/error'
import { buildSystemPrompt, compactBusinessContext } from './prompt-builder.service'

const aiResponseSchema = z.object({
  reply: z.string().min(1),
  intent: z.string().default('general'),
  confidence: z.number().min(0).max(1),
  should_handoff: z.boolean(),
  should_create_lead: z.boolean(),
  should_book_appointment: z.boolean(),
  collected_customer_data: z.object({
    name: z.string().optional(),
    email: z.string().optional(),
    phone: z.string().optional(),
  }).default({}),
})

export interface AIContext {
  conversationId: string
  customerId: string
  messages: Array<{ role: string; content: string }>
  businessSettings?: Record<string, any> | null
  businessProfile?: Record<string, any> | null
}

export class AIOrchestrator {
  private readonly aiService?: AIService
  readonly embeddingService: EmbeddingService

  constructor(aiService?: AIService, embeddingService?: EmbeddingService) {
    this.aiService = aiService
    this.embeddingService = embeddingService || new EmbeddingService()
  }

  async processMessage(context: AIContext, message: string): Promise<AIResponse> {
    const startedAt = Date.now()
    const aiService = this.aiService || new AIService()
    const retrievalStartedAt = Date.now()
    const knowledge = await this.searchContext(message)
    logger.ai('Knowledge retrieval completed', {
      conversationId: context.conversationId,
      durationMs: Date.now() - retrievalStartedAt,
      contextLength: knowledge.length,
    })
    const systemPrompt = buildSystemPrompt(compactBusinessContext(context.businessSettings || {}, context.businessProfile || {}), knowledge)
    const generationStartedAt = Date.now()
    const response = await this.withTimeout(
      aiService.generateResponse(systemPrompt, [
        ...context.messages.map(item => ({ role: item.role === 'user' ? 'user' as const : 'assistant' as const, content: item.content })),
        ...(context.messages.at(-1)?.content === message ? [] : [{ role: 'user' as const, content: message }]),
      ]),
      20_000
    )
    logger.ai('AI generation completed', {
      conversationId: context.conversationId,
      durationMs: Date.now() - generationStartedAt,
      totalDurationMs: Date.now() - startedAt,
    })
    const parsed = aiResponseSchema.safeParse(response.result)
    if (!parsed.success) {
      logger.warn('AI provider returned an invalid response', {
        conversationId: context.conversationId,
        issues: parsed.error.issues.map(issue => issue.path.join('.')),
      })
      return {
        reply: 'I could not complete that request. I will connect you with the team.',
        intent: 'human_handoff',
        confidence: 0,
        should_handoff: true,
        should_create_lead: false,
        should_book_appointment: false,
        collected_customer_data: {}, sourcesUsed: [],
      }
    }
    return { ...parsed.data, intent: parsed.data.intent === 'general' ? 'general_enquiry' : 'unknown', sourcesUsed: [] }
  }

  async processDocument(
    documentId: string,
    sourceType: string,
    sourceUrl?: string,
    fileBuffer?: Buffer
  ): Promise<void> {
    const supabase = await createServiceSupabaseClient()
    try {
      const processed = await DocumentProcessor.extractText(sourceType, sourceUrl, fileBuffer)
      const chunks = DocumentProcessor.chunkText(processed.content)
      if (!chunks.length) throw new Error('The document did not contain readable text')
      const embeddings = await this.embeddingService.generateEmbeddings(chunks.map(chunk => chunk.content))
      const rows = chunks.map((chunk, index) => ({
        document_id: documentId,
        content: chunk.content,
        embedding: embeddings[index].embedding,
        metadata: processed.metadata,
        chunk_index: chunk.index,
      }))
      const { error: chunkError } = await supabase.from('knowledge_chunks').insert(rows)
      if (chunkError) {
        throw new Error(errorMessage('Failed to insert knowledge chunks', chunkError), { cause: chunkError })
      }
      const { error: completionError } = await supabase.from('knowledge_documents').update({
        status: 'completed',
        error_message: null,
        updated_at: new Date().toISOString(),
      }).eq('id', documentId)
      if (completionError) {
        throw new Error(errorMessage('Failed to mark knowledge document completed', completionError), { cause: completionError })
      }
    } catch (error) {
      const normalizedError = normalizeError(error)
      const { error: failureUpdateError } = await supabase.from('knowledge_documents').update({
        status: 'failed',
        error_message: normalizedError.message.slice(0, 500),
        updated_at: new Date().toISOString(),
      }).eq('id', documentId)
      if (failureUpdateError) {
        normalizedError.failureStatusUpdate = normalizeError(failureUpdateError)
      }
      logger.error('Knowledge document processing failed', normalizedError, { documentId })
      throw new Error(normalizedError.message || 'Knowledge document processing failed', { cause: error })
    }
  }

  private async searchContext(query: string): Promise<string> {
    try {
      const supabase = await createServiceSupabaseClient()
      const embedding = await this.embeddingService.generateEmbedding(query)
      const { data, error } = await supabase.rpc('match_knowledge_chunks', {
        query_embedding: embedding,
        match_threshold: 0.65,
        match_count: 5,
      })
      if (error) throw error
      return (data || []).map((item: { content: string }) => item.content).join('\n\n')
    } catch (error) {
      logger.warn('Knowledge lookup unavailable; refusing ungrounded generation', {
        error: normalizeError(error),
      })
      throw new Error('Knowledge retrieval is unavailable')
    }
  }

  private async withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
    let timeout: ReturnType<typeof setTimeout>
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timeout = setTimeout(() => reject(new Error('AI provider timed out')), milliseconds)
        }),
      ])
    } finally {
      clearTimeout(timeout!)
    }
  }
}
