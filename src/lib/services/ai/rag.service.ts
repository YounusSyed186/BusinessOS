import { createServiceSupabaseClient } from '@/lib/supabase/server'
import { EmbeddingService } from './embedding.service'
import { getAIPipelineConfig } from './pipeline-config'
import { measureStage, PipelineMetadata, withTimeout } from './pipeline-timing'
import { logger } from '@/lib/utils/logger'
import { createHash } from 'crypto'

const NON_RAG = [/^(hi|hello|hey|salam|assalamu alaikum|namaste)[!. ]*$/i, /^(thanks|thank you|thx|shukriya)[!. ]*$/i, /^(ok|okay|sure|yes|no|done|haan|nahi)[!. ]*$/i]
export function knowledgeRetrievalDecision(message: string, ragEnabled = getAIPipelineConfig().AI_RAG_ENABLED) {
  const value = message.trim()
  if (!ragEnabled) return { use: false, reason: 'disabled' }
  if (value.length < 3) return { use: false, reason: 'very_short' }
  if (NON_RAG.some(pattern => pattern.test(value))) return { use: false, reason: 'conversational_acknowledgement' }
  if (/^(human|agent|talk to (a )?person|ai takeover)$/i.test(value)) return { use: false, reason: 'takeover_command' }
  return { use: true as const }
}

export async function retrieveKnowledge(message: string, metadata: PipelineMetadata) {
  const config = getAIPipelineConfig()
  try {
    const supabase = await createServiceSupabaseClient()
    const { data: versionRow } = await supabase.from('knowledge_documents').select('updated_at').in('status', ['ready', 'completed']).order('updated_at', { ascending: false }).limit(1).maybeSingle()
    const knowledgeVersion = versionRow?.updated_at || 'empty'
    const normalized = message.trim().toLocaleLowerCase().replace(/\s+/g, ' ')
    const cacheKey = createHash('sha256').update(`${metadata.businessId || 'shared'}:${knowledgeVersion}:${normalized}`).digest('hex')
    const { data: cached } = await supabase.from('ai_knowledge_cache').select('context,match_count').eq('cache_key', cacheKey).gt('expires_at', new Date().toISOString()).maybeSingle()
    if (cached) return { context: cached.context, count: cached.match_count, degraded: false, cached: true }
    const embedding = await measureStage('generate_embedding', () => withTimeout(new EmbeddingService().generateEmbedding(message), config.AI_EMBEDDING_TIMEOUT_MS, 'Embedding'), metadata)
    const result = await measureStage('search_knowledge', () => withTimeout(Promise.resolve(supabase.rpc('match_knowledge_chunks', {
      query_embedding: embedding, match_threshold: config.AI_RAG_SIMILARITY_THRESHOLD, match_count: config.AI_RAG_MATCH_COUNT,
    })), config.AI_KNOWLEDGE_SEARCH_TIMEOUT_MS, 'Knowledge search'), metadata)
    if (result.error) throw result.error
    const matches = (result.data || []).slice(0, config.AI_RAG_MATCH_COUNT)
    const context = matches.map((item: { content: string }, index: number) => `Knowledge ${index + 1}:\n${item.content.slice(0, 1500)}`).join('\n\n')
    const { error: cacheError } = await supabase.from('ai_knowledge_cache').upsert({ cache_key: cacheKey, knowledge_version: knowledgeVersion, context, match_count: matches.length, expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString() })
    if (cacheError) logger.warn('Knowledge cache write failed', { ...metadata, errorCode: cacheError.code })
    return { context, count: matches.length, degraded: false, cached: false }
  } catch (error) {
    logger.warn('RAG unavailable; continuing with compact business context', { ...metadata, errorName: error instanceof Error ? error.name : 'UnknownError' })
    return { context: '', count: 0, degraded: true }
  }
}
