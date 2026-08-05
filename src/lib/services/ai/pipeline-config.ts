import { z } from 'zod'

const booleanFromEnv = z.preprocess(value => value === undefined ? undefined : value === 'true', z.boolean())
const integer = (fallback: number, min: number, max: number) => z.coerce.number().int().min(min).max(max).default(fallback)

const schema = z.object({
  AI_HISTORY_MESSAGE_LIMIT: integer(10, 4, 20),
  AI_MAX_OUTPUT_TOKENS: integer(300, 100, 600),
  AI_RAG_ENABLED: booleanFromEnv.default(true),
  AI_RAG_MATCH_COUNT: integer(3, 1, 5),
  AI_RAG_SIMILARITY_THRESHOLD: z.coerce.number().min(0).max(1).default(0.75),
  AI_EMBEDDING_TIMEOUT_MS: integer(2500, 250, 30000),
  AI_KNOWLEDGE_SEARCH_TIMEOUT_MS: integer(2000, 250, 30000),
  AI_GENERATION_TIMEOUT_MS: integer(12000, 1000, 60000),
  WHATSAPP_SEND_TIMEOUT_MS: integer(8000, 1000, 30000),
  AI_SIDE_EFFECT_TIMEOUT_MS: integer(5000, 500, 30000),
  AI_INTERMEDIATE_MESSAGE_DELAY_MS: integer(1500, 500, 10000),
  AI_EXTENDED_PROGRESS_DELAY_MS: integer(18000, 10000, 60000),
  AI_APPOINTMENT_LOOKUP_TIMEOUT_MS: integer(10000, 1000, 30000),
  AI_EXTERNAL_INTEGRATION_TIMEOUT_MS: integer(15000, 1000, 60000),
  AI_JOB_MAX_ATTEMPTS: integer(5, 1, 20),
})

export type AIPipelineConfig = z.infer<typeof schema>
let cached: AIPipelineConfig | undefined

export function getAIPipelineConfig(): AIPipelineConfig {
  cached ||= schema.parse(process.env)
  return cached
}
