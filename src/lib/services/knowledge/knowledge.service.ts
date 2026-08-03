import { createServerSupabaseClient } from '@/lib/supabase/server'
import { AIOrchestrator } from '@/lib/services/ai/orchestrator.service'
import { errorMessage, normalizeError } from '@/lib/utils/error'

export class KnowledgeService {
  private orchestrator: AIOrchestrator

  constructor() {
    this.orchestrator = new AIOrchestrator()
  }

  /**
   * Create a new knowledge document
   */
  async createDocument(
    userId: string,
    title: string,
    sourceType: string,
    sourceUrl?: string,
    content?: string
  ): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: document, error } = await supabase
      .from('knowledge_documents')
      .insert({
        user_id: userId,
        title,
        source_type: sourceType,
        source_url: sourceUrl || null,
        status: 'processing',
      })
      .select()
      .single()

    if (error) {
      throw new Error(`Failed to create document: ${error.message}`)
    }

    // Process document asynchronously
    await this.processDocument(userId, document.id, sourceType, sourceUrl, content)

    return document
  }

  /**
   * Process document asynchronously
   */
  private async processDocument(
    userId: string,
    documentId: string,
    sourceType: string,
    sourceUrl?: string,
    content?: string
  ): Promise<void> {
    try {
      let fileBuffer: Buffer | undefined

      // If content is provided directly (text, faq, manual)
      if (content && ['text', 'faq', 'manual'].includes(sourceType)) {
        fileBuffer = Buffer.from(content, 'utf-8')
      }

      await this.orchestrator.processDocument(
        userId,
        documentId,
        sourceType,
        sourceUrl,
        fileBuffer
      )
    } catch (error) {
      console.error('Error processing document:', normalizeError(error))
      throw new Error(errorMessage('Knowledge document processing failed', error), { cause: error })
    }
  }

  /**
   * Get all documents for a user
   */
  async getDocuments(userId: string, page: number = 1, limit: number = 20): Promise<any> {
    const supabase = await createServerSupabaseClient()
    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data: documents, error, count } = await supabase
      .from('knowledge_documents')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      throw new Error(`Failed to fetch documents: ${error.message}`)
    }

    return {
      documents,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    }
  }

  /**
   * Get document by ID
   */
  async getDocument(userId: string, documentId: string): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: document, error } = await supabase
      .from('knowledge_documents')
      .select('*')
      .eq('id', documentId)
      .eq('user_id', userId)
      .single()

    if (error) {
      throw new Error('Document not found')
    }

    return document
  }

  /**
   * Delete document
   */
  async deleteDocument(userId: string, documentId: string): Promise<void> {
    const supabase = await createServerSupabaseClient()

    const { error } = await supabase
      .from('knowledge_documents')
      .delete()
      .eq('id', documentId)
      .eq('user_id', userId)

    if (error) {
      throw new Error(`Failed to delete document: ${error.message}`)
    }
  }

  /**
   * Search knowledge base
   */
  async searchKnowledge(userId: string, query: string, matchCount: number = 5, matchThreshold: number = 0.7): Promise<any> {
    const supabase = await createServerSupabaseClient()

    // Generate embedding for the query
    const queryEmbedding = await this.orchestrator.embeddingService.generateEmbedding(query)

    // Search using RPC function
    const { data: results, error } = await supabase.rpc('match_knowledge_chunks', {
      query_embedding: queryEmbedding,
      match_threshold: matchThreshold,
      match_count: matchCount,
      match_user_id: userId,
    })

    if (error) {
      throw new Error(`Failed to search knowledge base: ${error.message}`)
    }

    return {
      results: results || [],
      query,
    }
  }

  /**
   * Get document chunks
   */
  async getDocumentChunks(userId: string, documentId: string): Promise<any> {
    const supabase = await createServerSupabaseClient()

    const { data: chunks, error } = await supabase
      .from('knowledge_chunks')
      .select('*')
      .eq('document_id', documentId)
      .eq('user_id', userId)
      .order('chunk_index', { ascending: true })

    if (error) {
      throw new Error(`Failed to fetch chunks: ${error.message}`)
    }

    return chunks
  }
}
