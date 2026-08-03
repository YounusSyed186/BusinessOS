# BusinessOS AI

AI-powered WhatsApp assistant for small businesses. Connect your WhatsApp Business account, upload your knowledge base, and let an AI agent automatically communicate with customers 24/7.

## Features

- 🤖 AI-powered customer communication
- 📚 RAG knowledge base with Gemini embeddings
- 💬 WhatsApp integration (Meta Cloud API & Twilio)
- 👥 Customer management
- 🎯 Lead qualification and tracking
- 📅 Appointment booking
- 🔄 AI/Human handoff
- 📊 Conversation history and analytics

## Tech Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS
- **Backend**: Next.js API Routes
- **Database**: Supabase PostgreSQL with pgvector
- **Auth**: Supabase Auth
- **AI**: Groq LLM + Gemini Embeddings
- **Integrations**: Meta WhatsApp Cloud API, Twilio WhatsApp API

## Prerequisites

- Node.js 18+ installed
- Supabase account
- Meta Developer account (for WhatsApp)
- Twilio account (optional, for WhatsApp)
- Gemini API key
- Groq API key

## Local Setup

### 1. Clone and Install

```bash
git clone <your-repo-url>
cd businessOS
npm install
```

### 2. Supabase Setup

1. Create a new project at [supabase.com](https://supabase.com)
2. Go to SQL Editor in your Supabase dashboard
3. Run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_knowledge_base.sql`
   - `supabase/migrations/004_leads_appointments.sql`
4. Enable pgvector extension in Supabase Dashboard → Database → Extensions

### 3. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Configure the following variables:

#### Supabase
- `NEXT_PUBLIC_SUPABASE_URL`: Your Supabase project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`: Your Supabase anon key
- `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase service role key

#### Gemini AI
- `GEMINI_API_KEY`: Get from [Google AI Studio](https://makersuite.google.com/app/apikey)
- `GEMINI_EMBEDDING_MODEL`: Default is `text-embedding-004`

#### Groq AI
- `GROQ_API_KEY`: Get from [console.groq.com](https://console.groq.com)
- `GROQ_MODEL`: Default is `llama-3.3-70b-versatile`

#### Meta WhatsApp (Optional)
- `META_APP_ID`: Your Meta App ID
- `META_APP_SECRET`: Your Meta App Secret
- `META_VERIFY_TOKEN`: Custom token for webhook verification
- `META_ACCESS_TOKEN`: Your WhatsApp Business Access Token
- `META_PHONE_NUMBER_ID`: Your WhatsApp Phone Number ID
- `META_WABA_ID`: Your WhatsApp Business Account ID

#### Twilio WhatsApp (Optional)
- `TWILIO_ACCOUNT_SID`: Your Twilio Account SID
- `TWILIO_AUTH_TOKEN`: Your Twilio Auth Token
- `TWILIO_WHATSAPP_NUMBER`: Your Twilio WhatsApp number (format: `whatsapp:+1234567890`)

#### Application
- `NEXT_PUBLIC_APP_URL`: Your application URL (default: `http://localhost:3000`)

### 4. Run Development Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Database Migrations

To apply database migrations:

```bash
# Using Supabase CLI (recommended)
npm run db:migrate

# Or manually run SQL files in Supabase Dashboard → SQL Editor
```

## Meta WhatsApp Setup

1. Create a Meta Developer App at [developers.facebook.com](https://developers.facebook.com)
2. Add WhatsApp product to your app
3. Configure webhook:
   - Webhook URL: `https://your-domain.com/api/webhooks/meta/whatsapp`
   - Verify Token: The same value as `META_VERIFY_TOKEN` in your `.env.local`
   - Subscribe to: `messages` field
4. Generate temporary access token or use permanent token
5. Add your phone number in WhatsApp → API Setup

## Twilio WhatsApp Setup

1. Create a Twilio account at [twilio.com](https://twilio.com)
2. Enable WhatsApp in your Twilio console
3. Configure webhook:
   - Webhook URL: `https://your-domain.com/api/webhooks/twilio/whatsapp`
   - Method: POST
4. Copy your Account SID, Auth Token, and WhatsApp number to `.env.local`

## Project Structure

```
src/
├── app/
│   ├── api/                    # API routes
│   │   ├── auth/              # Authentication endpoints
│   │   ├── business/          # Business profile & settings
│   │   ├── customers/         # Customer management
│   │   ├── conversations/     # Conversation management
│   │   ├── leads/             # Lead management
│   │   ├── appointments/      # Appointment management
│   │   ├── knowledge/         # Knowledge base
│   │   └── webhooks/          # WhatsApp webhooks
│   ├── auth/                  # Auth pages (login, signup)
│   ├── dashboard/             # Dashboard pages
│   └── layout.tsx             # Root layout
├── lib/
│   ├── services/              # Business logic services
│   │   ├── ai/               # AI services (Gemini, Groq)
│   │   └── whatsapp/         # WhatsApp providers
│   ├── supabase/             # Supabase clients
│   └── utils/                # Utilities & validation
└── types/                     # TypeScript type definitions

supabase/
└── migrations/                # Database migrations
```

## API Endpoints

### Authentication
- `POST /api/auth/callback` - OAuth callback
- `POST /api/auth/signout` - Sign out

### Business
- `GET /api/business/profile` - Get business profile
- `POST /api/business/profile` - Update business profile
- `GET /api/business/settings` - Get business settings
- `POST /api/business/settings` - Update business settings

### Customers
- `GET /api/customers` - List customers
- `POST /api/customers` - Create customer
- `GET /api/customers/:id` - Get customer
- `PUT /api/customers/:id` - Update customer
- `DELETE /api/customers/:id` - Delete customer

### Conversations
- `GET /api/conversations` - List conversations
- `POST /api/conversations` - Create conversation
- `GET /api/conversations/:id/messages` - Get messages
- `POST /api/conversations/:id/messages` - Send message
- `POST /api/conversations/:id/takeover` - Human takeover
- `POST /api/conversations/:id/assign-ai` - Assign to AI
- `GET /api/conversations/:id/activity` - Get activity log

### Leads
- `GET /api/leads` - List leads
- `POST /api/leads` - Create lead
- `GET /api/leads/:id` - Get lead
- `PUT /api/leads/:id` - Update lead
- `DELETE /api/leads/:id` - Delete lead

### Appointments
- `GET /api/appointments` - List appointments
- `POST /api/appointments` - Create appointment
- `GET /api/appointments/:id` - Get appointment
- `PUT /api/appointments/:id` - Update appointment
- `DELETE /api/appointments/:id` - Delete appointment

### Knowledge Base
- `GET /api/knowledge` - List documents
- `POST /api/knowledge` - Create document
- `POST /api/knowledge/search` - Search knowledge base

### Webhooks
- `GET /api/webhooks/meta/whatsapp` - Meta webhook verification
- `POST /api/webhooks/meta/whatsapp` - Meta webhook events
- `POST /api/webhooks/twilio/whatsapp` - Twilio webhook events

## Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode
npm run test:watch
```

## Security

- All API routes verify authentication using Supabase Auth
- Row Level Security (RLS) enabled on all database tables
- User ownership enforced on all database queries
- API keys and secrets stored in environment variables
- Webhook signature validation (to be implemented)
- Input validation using Zod schemas

## Development Phases

This project is being built in phases:

1. ✅ **Phase 1**: Foundation (Auth, Database, Basic API)
2. ✅ **Phase 2**: Core Data Models (Customers, Conversations, Messages)
3. ⏳ **Phase 3**: Knowledge Base (Document processing, Embeddings)
4. ⏳ **Phase 4**: AI Services (Groq, Gemini, RAG)
5. ⏳ **Phase 5**: Meta WhatsApp Integration
6. ⏳ **Phase 6**: Twilio Integration
7. ⏳ **Phase 7**: Human/AI Handoff
8. ⏳ **Phase 8**: Lead Management
9. ⏳ **Phase 9**: Appointment Management
10. ⏳ **Phase 10**: Analytics & Polish

## License

MIT

## Support

For issues and questions, please open an issue on GitHub.