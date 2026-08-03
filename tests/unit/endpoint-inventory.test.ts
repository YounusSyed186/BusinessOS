import fs from 'fs'
import path from 'path'

const expected: Record<string, string[]> = {
  'analytics/route.ts': ['GET'],
  'appointments/route.ts': ['GET', 'POST'],
  'appointments/[id]/route.ts': ['GET', 'PUT', 'DELETE'],
  'auth/callback/route.ts': ['GET'],
  'auth/signout/route.ts': ['POST'],
  'business/profile/route.ts': ['GET', 'POST'],
  'business/settings/route.ts': ['GET', 'POST'],
  'conversations/route.ts': ['GET', 'POST'],
  'conversations/[id]/activity/route.ts': ['GET'],
  'conversations/[id]/assign-ai/route.ts': ['POST'],
  'conversations/[id]/messages/route.ts': ['GET', 'POST'],
  'conversations/[id]/takeover/route.ts': ['POST'],
  'customers/route.ts': ['GET', 'POST'],
  'customers/[id]/route.ts': ['GET', 'PUT', 'DELETE'],
  'integrations/route.ts': ['GET', 'POST'],
  'integrations/[id]/route.ts': ['PUT', 'DELETE'],
  'knowledge/route.ts': ['GET', 'POST'],
  'knowledge/[id]/route.ts': ['DELETE'],
  'knowledge/search/route.ts': ['POST'],
  'leads/route.ts': ['GET', 'POST'],
  'leads/[id]/route.ts': ['GET', 'PUT', 'DELETE'],
  'webhooks/meta/whatsapp/route.ts': ['GET', 'POST'],
  'webhooks/twilio/whatsapp/route.ts': ['POST'],
}

describe('API endpoint inventory', () => {
  it.each(Object.entries(expected))('%s exports its documented methods', (relative, methods) => {
    const source = fs.readFileSync(path.join(process.cwd(), 'src/app/api', relative), 'utf8')
    methods.forEach(method => expect(source).toMatch(new RegExp(`export async function ${method}\\b`)))
  })
})
