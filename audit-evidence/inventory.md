# Application Inventory

Next.js 14 App Router serves React/Tailwind pages and route APIs. Supabase provides cookie authentication, PostgreSQL, RLS, Storage, and pgvector. Gemini creates 768-dimension embeddings, Groq creates assistant replies, and Meta/Twilio adapters target WhatsApp.

## UI routes

Login, signup, dashboard, customers, conversations, conversation detail, leads, appointments, knowledge, settings, integrations, and not-found.

## API surface

- Analytics: `GET /api/analytics`
- Auth: callback and signout
- Business profile/settings: get and update
- Customers, leads, appointments: collection get/create and item get/update/delete
- Conversations: list/create, messages, activity, takeover, and assign-AI
- Knowledge: list/create/delete/search
- Integrations: list/create/update/delete
- Webhooks: Meta verification/events and Twilio events

The 23 route modules expose 38 HTTP handlers.

## Data model

`profiles`, `business_settings`, `customers`, `conversations`, `messages`, `conversation_activity`, `knowledge_documents`, `knowledge_chunks`, `leads`, `appointments`, and `integrations`; private `knowledge-documents` storage; `match_knowledge_chunks` vector RPC.

## Explicitly absent

No implementation was found for workspaces, roles/memberships, invitations, teams, projects, tasks, billing, admin, password reset, user-facing audit logs, durable jobs, health checks, monitoring, feature flags, CI/CD, deployment manifests, or backup/restore runbooks.
