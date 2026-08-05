# AI pipeline refactor report

## Root cause and previous pipeline

Inbound Twilio/Meta webhooks called `storeAndEnqueueAIMessage`, which atomically stored messages and inserted `ai_message_jobs`. The worker RPC claimed five jobs and `processAIMessageBatch` ran the entire batch concurrently. Each job loaded all active services with all plans and features, all active rules, broad database records, twenty messages followed by a fixed-count history slice, and optional document RAG. `buildStructuredSystemPrompt` serialized the complete objects. `AIService` defaulted to the Groq 70B model and provider failures degraded to a fallback; an oversized request had no prompt-aware retry path. The reply was delivered before lead/appointment post-processing. Human takeover was checked before generation.

This combination caused both oversized individual requests and token-per-minute bursts. Jobs for one conversation could also be claimed together and each could send an obsolete reply or fallback.

## Final pipeline

Webhook validation -> transactional inbound storage/job enqueue -> deterministic contact extraction and persistence -> conversation-safe atomic claim -> stale-job coalescing -> human-takeover check -> deterministic intent -> query embedding -> top-four business-scoped semantic matches -> exact active service/plan hydration -> conditional rules -> token-budgeted history -> compact prompt builder -> hard token validation/progressive compaction -> Groq -> schema validation -> final stale-job check -> one WhatsApp reply -> controlled appointment/lead effects -> completion.

The embedding model remains the configured Gemini model (`GEMINI_EMBEDDING_MODEL`, default `text-embedding-004`) and explicitly requests 768 output dimensions, matching `vector(768)`. Chunking is one logical service, plan, FAQ, policy, or business-information item per embedding. Content hashes prevent unchanged re-embedding.

Retrieval uses business ID, active status, cosine similarity, a default 0.65 threshold, and a maximum of four results. IDs from metadata are hydrated from normal tables; current prices, currency, active status, and features therefore do not rely on stale embedding text. A broad service-list intent bypasses detailed rows and loads only compact catalogue fields.

Prompt allocation defaults to 900 history tokens, 1,200 knowledge tokens, 500 rule tokens, a 3,500 total-input ceiling, and 400 reserved output tokens. Compaction removes optional rules, older history, weak knowledge, secondary services, excess features, and optional descriptions/state in that order. The current message is always retained. Prompts and customer PII are not logged.

Rules are selected from mandatory/always-apply core and safety rules plus intent categories (pricing, services, appointments, handoff, or business information). Worker concurrency defaults to one. The database partial index prevents two processing jobs for one conversation, and both pre-generation and pre-delivery checks supersede stale work.

Groq defaults to `llama-3.1-8b-instant`, temperature 0.3. A 413 causes a stronger rebuild and one compact retry, never an unchanged retry. A 429 uses provider retry-after or 2/5/10-second backoff. Other failures follow the durable job retry policy. Superseded jobs return before fallback or delivery.

## Operations

Apply `supabase/migrations/010_compact_ai_pipeline.sql` with `pnpm db:migrate` in the target environment. It creates the knowledge table/search RPC, indexing queue, rule/job fields, conversation processing constraint, and revised atomic claim RPC.

- Preview backlog reconciliation: `pnpm queue:reconcile --dry-run`
- Apply backlog reconciliation: `pnpm queue:reconcile`
- Preview knowledge indexing: `pnpm knowledge:reindex --dry-run`
- Reindex all: `pnpm knowledge:reindex`
- One business: `pnpm knowledge:reindex --business=<uuid>`
- Force refresh: `pnpm knowledge:reindex --force`
- Tests: `npm test -- --runInBand`
- Types: `npm run typecheck`
- Production verification: `npm run build`

## Environment

Added: `AI_MAX_INPUT_TOKENS`, `AI_MAX_OUTPUT_TOKENS`, `AI_HISTORY_TOKEN_BUDGET`, `AI_KNOWLEDGE_TOKEN_BUDGET`, `AI_RULES_TOKEN_BUDGET`, `AI_RETRIEVAL_LIMIT`, `AI_RETRIEVAL_THRESHOLD`, `AI_WORKER_CONCURRENCY`, `AI_MAX_RETRIES`, `AI_ENABLE_PROMPT_LOGGING`, and `AI_ENABLE_FULL_PROMPT_LOGGING`. `GROQ_MODEL` now documents the required default.

## Verification and limitations

The local suite passes 95/95 tests, TypeScript checking passes, and the optimized Next.js production build succeeds. The migration was created but not applied to a remote Supabase project from this workspace. FAQ/policy source CRUD tables do not exist in the current schema; the index supports these source types, but those records must be supplied through a future admin data model. `knowledge_index_jobs` makes CRUD-triggered work visible and retryable; a separately scheduled consumer or the reindex command must process that queue.
