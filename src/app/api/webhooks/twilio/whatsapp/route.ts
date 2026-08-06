import { NextResponse } from 'next/server'
import { TwilioWhatsAppProvider } from '@/lib/services/whatsapp/twilio.provider'
import { storeAndEnqueueAIMessage } from '@/lib/jobs/ai-message.job'
import { processAIMessageBatch } from '@/lib/services/ai/ai-message.processor'
import { logger } from '@/lib/utils/logger'
import { validateRequest } from 'twilio'
import { createServiceSupabaseClient } from '@/lib/supabase/server'

function getPublicRequestUrl(request: Request): string {
  const internalUrl = new URL(request.url)
  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const forwardedProto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim()

  if (!forwardedHost) return request.url

  const protocol = forwardedProto || internalUrl.protocol.replace(':', '')
  return `${protocol}://${forwardedHost}${internalUrl.pathname}${internalUrl.search}`
}

function normalizeWhatsAppNumber(value: unknown): string {
  const number = String(value || '').trim().toLowerCase()
  return number.startsWith('whatsapp:') ? number : `whatsapp:${number}`
}

export async function POST(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  const startedAt = Date.now()
  
  try {
    logger.webhook('Twilio WhatsApp webhook received', 'twilio', { requestId })

    const contentType = request.headers.get('content-type') || ''
    let payload: any = {}
    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData()
      formData.forEach((value, key) => {
        payload[key] = value
      })
    } else {
      const rawBody = await request.text()
      payload = Object.fromEntries(new URLSearchParams(rawBody))
    }
    const signature = request.headers.get('x-twilio-signature') || ''
    const authToken = process.env.TWILIO_AUTH_TOKEN || ''
    const publicRequestUrl = getPublicRequestUrl(request)
    
    // Diagnostic logging
    console.log("DIAGNOSTIC - Twilio Signature Validation:");
    console.log("  URL evaluated:", publicRequestUrl);
    console.log("  Signature received:", signature);
    console.log("  Auth Token configured:", authToken ? "present (length " + authToken.length + ")" : "missing");
    console.log("  Payload keys:", Object.keys(payload));
    console.log("  Payload values:", JSON.stringify(payload));
    
    const isValid = authToken && validateRequest(authToken, signature, publicRequestUrl, payload);
    console.log("  Validation result:", isValid);

    if (!isValid) {
      logger.warn('Rejected Twilio webhook with invalid signature', { requestId })
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    logger.info('AI pipeline stage completed', { stage: 'validate_webhook', requestId, provider: 'twilio', durationMs: Date.now() - startedAt })

    const provider = new TwilioWhatsAppProvider()
    // Parse incoming message
    const message = await provider.parseIncomingMessage(payload)
    
    if (!message) {
      logger.debug('Twilio webhook: no message to process', { requestId })
      return NextResponse.json({ status: 'ok' })
    }

    const service = await createServiceSupabaseClient()
    const integrationStartedAt = Date.now()
    const { data: integrations } = await service
      .from('integrations')
      .select('config')
      .eq('provider', 'twilio')
      .eq('is_enabled', true)
      .contains('config', { account_sid: payload.AccountSid })
    const integration = integrations?.find(candidate =>
      normalizeWhatsAppNumber(candidate.config?.whatsapp_number) === normalizeWhatsAppNumber(message.to)
    )
    if (!integration) {
      logger.error('No enabled Twilio integration matches the receiving number', undefined, { requestId })
      return NextResponse.json({ success: false, error: 'Integration not configured' }, { status: 503 })
    }
    logger.debug('Twilio integration resolved', { requestId, durationMs: Date.now() - integrationStartedAt })

    logger.webhook('Processing incoming message', 'twilio', { 
      requestId, 
      messageId: message.externalId,
      stage: 'enqueue_ai_job'
    })

    const queued = await storeAndEnqueueAIMessage(message, 'twilio', requestId)

    // Vercel runs the queue worker from vercel.json in production, but `next dev`
    // has no cron scheduler. Kick it locally so inbound WhatsApp messages do not
    // remain queued forever during development.
    if (process.env.NODE_ENV === 'development' && !queued.is_duplicate) {
      void processAIMessageBatch().catch(error => {
        logger.error('Local AI queue worker failed', error, { requestId })
      })
    }

    logger.webhook('Message processed successfully', 'twilio', {
      requestId,
      messageId: message.externalId,
      durationMs: Date.now() - startedAt,
      duplicate: queued.is_duplicate,
    })
    logger.info('AI pipeline stage completed', { stage: 'total_webhook_duration', requestId, provider: 'twilio', messageId: message.externalId, durationMs: Date.now() - startedAt })

    // Return empty TwiML response
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response></Response>`

    return new NextResponse(twiml, {
      status: 200,
      headers: {
        'Content-Type': 'text/xml',
      },
    })
  } catch (error) {
    logger.error('Twilio webhook processing error', error, { requestId })
    return NextResponse.json({ success: false, error: 'Processing failed' }, { status: 500 })
  }
}
