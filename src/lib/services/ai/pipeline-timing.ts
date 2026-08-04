import { logger } from '@/lib/utils/logger'

export interface PipelineMetadata {
  requestId: string
  provider: 'twilio' | 'meta'
  businessId?: string
  conversationId?: string
  messageId?: string
  ragUsed?: boolean
  historyMessageCount?: number
  knowledgeMatchCount?: number
  model?: string
  inputTokens?: number
  outputTokens?: number
  [key: string]: unknown
}

export async function measureStage<T>(stage: string, operation: () => Promise<T>, metadata: PipelineMetadata): Promise<T> {
  const startedAt = performance.now()
  try {
    const result = await operation()
    logger.info('AI pipeline stage completed', { stage, durationMs: Math.round(performance.now() - startedAt), ...metadata })
    return result
  } catch (error) {
    logger.error('AI pipeline stage failed', error, { stage, durationMs: Math.round(performance.now() - startedAt), ...metadata })
    throw error
  }
}

export async function withTimeout<T>(operation: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<T>((_, reject) => { timeoutId = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs) }),
    ])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
  }
}

