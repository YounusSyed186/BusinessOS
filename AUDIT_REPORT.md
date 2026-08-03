# BusinessOS Production and UI/UX Audit

**Audit date:** 2026-08-03  
**Mode:** findings only; application source was not changed  
**Verdict:** **Not production-ready**

## Executive summary

BusinessOS is a compact Next.js/Supabase application with pgvector, Gemini embeddings, Groq generation, and Meta/Twilio WhatsApp adapters. Its basic structure is coherent: all 47 existing tests pass, TypeScript and ESLint pass, authentication redirects work, RLS policies and ownership filters are widespread, webhook signatures are checked, uploads are private, and request validation is generally present.

The core product nevertheless cannot safely launch. Signed inbound WhatsApp events cannot persist because webhook processing uses an unauthenticated Supabase client and customer creation omits the required tenant ID. The dashboard's send action records a message without sending it to WhatsApp. Website ingestion allows unrestricted server-side URLs (SSRF). The installed Next.js line has multiple applicable high-severity advisories. Rate limiting and standard production security headers are absent.

The UI remains a generic CRUD prototype: raw UUIDs are primary inputs, integrations cannot be configured through the page, lists silently stop at 100 records, and the promised AI/citation/processing experience is absent. Authenticated browser/provider testing was not performed because no disposable account was supplied and existing secrets were treated as potentially production-sensitive.

| Area | Score / 10 |
| --- | ---: |
| Architecture | 5 |
| Security | 3 |
| API/business logic | 4 |
| Database | 5 |
| AI/RAG | 3.5 |
| Performance | 4 |
| Code quality | 6 |
| UI/UX | 4 |
| Accessibility | 5 |
| Production readiness | 2 |

**Estimated readiness:** MVP 55%; production 25%; UI 40%; UX 30%; mobile 45%; accessibility 45%.

## Scope and evidence boundaries

- Inventoried 12 page modules, 23 API route modules (38 handlers), 5 migrations, 9 Jest suites, and 47 tests.
- Inspected all source, migrations, environment contracts, APIs, providers, AI/RAG services, and shared UI.
- Ran tests, coverage, typecheck, lint, build attempt, npm audit, HTTP smoke checks, and public-page Chromium rendering.
- Confirmed screenshot: `audit-evidence/screenshots/login-390.png`. Detailed sanitized results: `audit-evidence/runtime-baseline.md`.
- No database writes or Gemini/Groq/Meta/Twilio calls were made. Firefox and Safari were source-inspected, not executed.
- Production compilation succeeded, but the local Next worker later exhausted its constrained heap. This is an incomplete environment-limited build result, not proof of a compilation defect.

## Launch blockers

### 1. Inbound WhatsApp processing cannot persist messages

- **Severity / priority:** Critical, P0; **effort:** 3–5 days
- **Affected:** both webhook POST handlers and `ConversationService.processIncomingMessage`.
- **Problem:** Webhooks have no authenticated Supabase cookie, but the service uses `createServerSupabaseClient()`. RLS therefore hides tenant data and blocks writes. Even with privilege, new customer insertion omits non-null `customers.user_id`.
- **Impact:** Valid inbound messages fail. Both handlers catch processing failures and return HTTP 200, preventing provider retry and silently losing messages.
- **Reproduce:** Trace signed webhook → `processIncomingMessage` → request-scoped client → customer insert. No tenant-resolution step or `user_id` exists.
- **Expected / actual:** Resolve the receiving provider account to one tenant and durably accept before acknowledging; instead anonymous data access fails and the error is acknowledged as success.
- **Fix:** Use a service-role ingestion service, map verified recipient/account IDs to enabled tenants, supply `user_id`, reserve event IDs idempotently, enqueue durable processing, and return retryable status until acceptance.
- **Files:** `src/lib/services/conversation.service.ts:24,123`; webhook routes; `supabase/migrations/001_initial_schema.sql:40`.

### 2. Dashboard sends are database-only false successes

- **Severity / priority:** Critical, P0; **effort:** 2–4 days
- **Affected:** conversation detail and `POST /api/conversations/:id/messages`.
- **Problem/impact:** The API inserts an outbound message/activity but never calls Meta or Twilio. Operators see success and history while customers receive nothing.
- **Reproduce:** Submit the form and trace the endpoint; no provider is instantiated and no provider message ID is stored.
- **Fix:** Route sends through one idempotent tenant-provider service; persist pending/sent/failed/delivered states and surface real delivery results.
- **Files:** `src/app/api/conversations/[id]/messages/route.ts:58`; `src/lib/services/conversation.service.ts:480`.

### 3. Authenticated SSRF in website ingestion

- **Severity / priority:** Critical, P0; **effort:** 1–2 days
- **Affected:** knowledge creation and `DocumentProcessor.extractFromWebsite`.
- **Problem/impact:** Any syntactically valid URL is fetched server-side with redirects and no IP/destination, response-size, content-type, or timeout controls. Users can probe loopback, cloud metadata, and internal services or exhaust resources.
- **Reproduce:** Submit a website source resolving to a private/link-local address; validation accepts it and server `fetch(url)` runs.
- **Fix:** Permit only public HTTP(S), validate DNS/IP on every redirect, prevent rebinding, and bound time, bytes, redirects, and content type.
- **Files:** `src/lib/utils/validation.ts:108`; `src/lib/services/knowledge/document-processor.ts:97`.

### 4. Vulnerable production dependency tree

- **Severity / priority:** High, P0; **effort:** 2–5 days
- **Evidence:** `npm audit --omit=dev` reports 2 high and 1 moderate vulnerable packages. Direct `next@14.2.35` falls within multiple DoS/SSRF/cache/disclosure advisory ranges; transitive PostCSS is high and direct UUID moderate.
- **Fix:** Upgrade to supported patched Next/React and UUID versions, keep one authoritative lockfile, then repeat build, audit, and regression testing.
- **Files:** package manifest and both lockfiles.

## High-priority findings

### 5. No rate limiting, quotas, or cost controls

- **Severity:** High; **effort:** 2–4 days
- **Impact:** Unbounded authentication, upload/parsing, embedding, LLM, database, and provider traffic can cause denial of service or cost abuse.
- **Evidence:** Full-source search found no limiter, per-tenant quota, concurrency cap, or 429 path.
- **Fix:** Add edge and per-user/tenant throttles, payload/cost quotas, ingestion concurrency limits, idempotency reservations, and observability.

### 6. Provider secrets are plaintext and runtime ignores tenant configuration

- **Severity:** High; **effort:** 4–8 days
- **Problem:** Integration secrets are stored in JSON without application encryption. Providers use process environment variables instead of the row. The API sets `is_connected=true` without testing connectivity, and the page has no create/configure fields.
- **Impact:** Database compromise exposes secrets; multi-tenant integration behavior is nonfunctional and status is misleading.
- **Fix:** Use a vault or envelope encryption, resolve per-tenant credentials, test connections, support rotation, and build a real setup/reconnect UI.
- **Files:** integrations routes/table, provider factory/adapters, integrations page.

### 7. RAG failures silently allow ungrounded generation

- **Severity:** High; **effort:** 3–6 days
- **Problem:** Embedding/RPC errors become empty context and Groq still runs. Grounding is prompt-only; sources returned by the RPC are discarded; no citations or evidence validation exists.
- **Impact:** Provider/database failure can become a confident uncited customer response.
- **Fix:** Make retrieval state explicit, hand off/refuse on missing evidence, propagate source IDs/titles, validate citations, and add retrieval/generation telemetry.
- **Files:** `src/lib/services/ai/orchestrator.service.ts:120`; `src/lib/services/ai/ai.service.ts:35`.

### 8. Knowledge processing is synchronous and non-transactional

- **Severity:** High; **effort:** 4–8 days
- **Problem:** Upload, full-buffer parsing, embedding calls, chunk writes, and status updates run in one request without a queue, cancellation, retry checkpoint, idempotency key, transaction, or orphan cleanup.
- **Impact:** Timeouts/retries create failed documents, orphaned files, duplicates, cost, and resource pressure.
- **Fix:** Return 202 after creating a job; process durably with deterministic chunks, retries, cleanup, and atomic publication.

### 9. Production security headers are absent

- **Severity:** High; **effort:** 1–2 days
- **Evidence:** Live login response lacked CSP, HSTS, frame protection, X-Content-Type-Options, Referrer-Policy, and Permissions-Policy and exposed `X-Powered-By`.
- **Fix:** Configure tested central headers, disable powered-by, use a nonce/hash CSP, and enforce HTTPS/HSTS at the production edge.
- **Files:** `next.config.js` and currently absent deployment configuration.

## Medium-priority findings

### 10. Cross-entity consistency is not enforced

- **Severity:** Medium; **effort:** 2–4 days
- Leads/appointments verify customer and conversation ownership separately but do not ensure the conversation belongs to that customer. The schema has no composite constraint, and many status/provider/channel fields are unconstrained text.
- Add API relationship validation, composite tenant/entity constraints, and domain checks for statuses, scores, thresholds, time order, and provider/channel combinations.

### 11. Message pagination is unbounded

- **Severity:** Medium; **effort:** under 1 day
- `limit` and `offset` use raw `parseInt` without finite, positive, or maximum checks. Reuse bounded validation and move growing histories to keyset pagination.
- **File:** `src/app/api/conversations/[id]/messages/route.ts:30`.

### 12. Internal knowledge errors reach clients

- **Severity:** Medium; **effort:** 1–2 days
- Knowledge failures return normalized diagnostic details and persist an error string displayed in the table. Return stable public codes/messages with request IDs; retain redacted causes only in restricted telemetry.
- **Files:** `src/app/api/knowledge/route.ts:160`; knowledge dashboard.

### 13. Coverage gate fails and core paths are untested

- **Severity:** Medium; **effort:** 1–3 weeks
- Tests pass, but coverage is 10.97% statements, 11.34% branches, 9.29% functions, and 10.71% lines against 70%. Jest cannot correctly instrument TSX because its transform matches only `.ts`.
- Fix TSX transformation and add behavioral API, RLS/tenant isolation, webhook/provider contract, RAG evaluation, accessibility, and Playwright E2E tests.

### 14. Operational readiness is absent

- **Severity:** Medium; **effort:** 1–2 weeks
- No CI/CD, health/readiness endpoint, centralized telemetry, error reporting, backup/restore evidence, migration rollback, feature flags, deployment manifest, or incident runbook exists.
- Add protected release gates, staged migrations, monitoring/tracing/alerts, backup drills, and rollback procedures.

## UI/UX and accessibility

1. **Raw IDs as controls (High):** leads, appointments, and conversations require pasted customer/conversation UUIDs. Use searchable permission-scoped selectors with human names.
2. **Integration UI is incomplete (High):** `fields={[]}` makes the page list/delete only. Add guided secret entry, connectivity tests, health, reconnect, and rotation.
3. **Lists truncate silently (High):** shared UI always requests page 1/limit 100 and client search sees only that subset. Add server search/sort/pagination, totals, bulk actions, and visible state.
4. **Knowledge form is not conditional (High):** URL, text, and file inputs all remain visible. Add source-specific controls, progress, retry/reprocess, preview, search, and processing diagnostics.
5. **AI/RAG experience is absent (High):** no streaming/stop/regenerate, retrieval scope, citations, source navigation, grounding status, feedback, or memory explanation.
6. **Mobile tables only scroll (Medium):** use priority columns, card/expanded rows, sticky action treatment, and readable entity names at 320–430 px.
7. **Navigation is a scrolling tab strip (Medium):** add mobile navigation, skip link, breadcrumbs where useful, overflow affordance, and role-aware visibility.
8. **Form recovery is weak (Medium):** errors are page-level, settings saves two resources concurrently without rollback, and edit forms do not preserve select controls. Add field errors and atomic/independent save semantics.
9. **Native destructive confirmation (Medium):** replace `window.confirm` with an accessible dialog explaining cascades and offering undo where possible.
10. **Feedback is minimal (Medium):** text-only loading, no send/delivery status, limited announcements, and no upload/embedding progress.
11. **Design tokens are incomplete (Low):** define typography, spacing, radius, shadow, focus, status, z-index, sizes, and governed shared components.
12. **Prototype signals (Medium):** fixed demo credentials are public; team/project/task/billing/admin/onboarding and dedicated analytics UI are absent; README status is stale.

Positive accessibility evidence includes visible labels, semantic tables, a labelled chat composer, and some alert/status roles. WCAG 2.2 AA is not demonstrated: there is no skip link, complete focus-management strategy, axe suite, consistent live announcements, reduced-motion treatment, or verified 200% zoom/device coverage.

| UI dimension | Score / 10 |
| --- | ---: |
| Visual design | 5 |
| Design system | 4 |
| Responsive/mobile | 4 |
| Navigation | 5 |
| Forms | 4 |
| Accessibility | 5 |
| Loading/errors | 4 |
| AI/RAG UX | 2 |
| Dashboard | 5 |
| Tables | 3 |
| Feedback | 4 |
| Performance | 6 (code estimate) |
| Browser compatibility | 5 (source inspection beyond Chromium) |
| Overall | 4 |

The interface is a prototype, not an enterprise-ready product. Settings, integrations, knowledge, conversation detail, and raw-ID workflows need substantive redesign. Authentication and dashboard cards need comparatively minor polish after functional/accessibility work.

## Feature and CRUD assessment

- Customers, leads, and appointments expose basic create/read/update/delete. Conversations expose create/list/messages/activity/mode but no delete. Knowledge exposes list/create/delete/search but no update. Integrations expose CRUD APIs but creation is absent from UI.
- Missing shared capabilities include bulk operations, soft delete/recovery, audit export, server search/sorting, visible pagination, conflict/version handling, and roles.
- Missing advertised surfaces include onboarding/workspaces/teams/projects/tasks/billing/profile/admin, password reset, explicit email verification UX, invitations, and user-facing audit logs.
- Misleading implementations: message “send” is DB-only; connected integration status is unverified; stored config is ignored; demo credentials are hardcoded; README says webhook verification is unimplemented although signatures are checked.

## AI/RAG assessment

| Dimension | Score / 10 | Summary |
| --- | ---: | --- |
| Ingestion | 4 | Formats supported; synchronous and SSRF-prone |
| Chunking | 4 | Fixed heuristic; punctuation-free text can exceed target |
| Embeddings | 6 | Dimension enforced; retries/circuit breaking absent |
| Retrieval | 4 | Tenant-filtered vector top-k only; no hybrid/dedupe/rerank/evaluation |
| Grounding | 3 | Prompt-only; proceeds on retrieval failure |
| Citations | 1 | Retrieved metadata is discarded |
| Prompt robustness | 2 | Retrieved text lacks trust boundaries/injection controls |
| Memory | 3 | Last 20 messages; no token budgeting/summarization semantics |
| Reliability | 3 | Generation timeout only; ingestion is not durable |

Before launch, create a versioned evaluation corpus with retrieval/grounding metrics, adversarial document/query cases, citation validation, no-context policy, tenant isolation tests, PII/retention controls, and model/provider observability.

## Database, performance, and browser notes

- RLS, private storage, user filters, and useful indexes exist. Review RPC execute privileges and set a safe `search_path`; service-role calls make `match_user_id` security-critical.
- Multi-table message/activity/lead/appointment flows are not transactional and often ignore secondary write failures. Customer cascades are destructive while UI confirmation is generic.
- The UI renders up to 100 rows without virtualization; messages lack bounded/keyset pagination; ingestion buffers full uploads/websites in memory.
- No Web Vitals, Lighthouse, bundle analysis, query plans, or production latency evidence exists, so performance scores are estimates.
- Firefox/Safari/mobile browsers were not executed. Source risks include native date/time differences, `100vh`, scroll-only tables/navigation, native confirmation variance, and modern API compatibility.

## Baseline

| Check | Result |
| --- | --- |
| Unit tests | Pass: 9 suites, 47 tests |
| Coverage | Fail: ~11% and TSX instrumentation errors |
| Typecheck / lint | Pass / pass |
| Build | Compiled, then local worker heap exhaustion; incomplete |
| Dependency audit | Fail: 2 high, 1 moderate |
| Unauthenticated runtime | Login 200; dashboard 307; customers API 401; invalid Meta verification 403 |

## Prioritized roadmap

### Before launch

1. Redesign tenant-aware durable webhook ingestion and prove inbound provider fixtures end to end.
2. Implement real outbound sends with idempotency and delivery states.
3. Eliminate SSRF; upgrade vulnerable dependencies; obtain clean CI build/audit.
4. Add throttling, security headers, vault-backed tenant secrets, and provider sandbox validation.
5. Prevent ungrounded AI responses and add tenant-isolation/RAG regression tests.
6. Move ingestion to a durable queue and add operational release/monitoring/backup gates.

### High/medium priority

1. Replace raw-ID workflows and build complete integration/knowledge experiences.
2. Add database relationship/domain constraints and transactional workflows.
3. Fix coverage tooling; add authenticated API/browser/accessibility/security suites.
4. Add search/sort/keyset pagination, recovery/audit history, responsive tables, and accessible shared components.
5. Add citations, source preview, retrieval filters, and transparent AI scope/memory.

Teams, projects, billing, admin, and visual polish can wait until messaging and RAG are reliable.

## Final verdict and historical context

BusinessOS is **not production-ready** and currently feels like a prototype. Its five greatest risks are lost inbound messages, false-success outbound sends, SSRF, vulnerable runtime dependencies, and ungrounded AI behavior. These and the associated abuse, secret, staging-E2E, and operational controls must be fixed before external launch.

The 2026-07-30 report correctly recorded improvements to SSR authentication, RLS migration safety, vector signatures, webhook signatures, secret redaction, route availability, validation, and basic UI states. This audit preserves those conclusions where supported, but supersedes its readiness implication after tracing full messaging/ingestion paths and executing the configured coverage and dependency gates.
