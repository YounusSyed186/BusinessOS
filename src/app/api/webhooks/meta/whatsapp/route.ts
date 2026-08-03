import { NextResponse } from 'next/server'
import { MetaWhatsAppProvider } from '@/lib/services/whatsapp/meta.provider'
import { ConversationService } from '@/lib/services/conversation.service'
import { logger } from '@/lib/utils/logger'
import { isValidMetaSignature } from '@/lib/webhook-security'
import { createServiceSupabaseClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  
  try {
    logger.debug('Meta webhook verification request', { requestId })

    const { searchParams } = new URL(request.url)
    const mode = searchParams.get('hub.mode')
    const token = searchParams.get('hub.verify_token')
    const challenge = searchParams.get('hub.challenge')

    // Verify token
    const verifyToken = process.env.META_VERIFY_TOKEN

    if (mode === 'subscribe' && token === verifyToken) {
      logger.info('Meta webhook verified successfully', { requestId })
      return new NextResponse(challenge, { status: 200 })
    }

    logger.warn('Meta webhook verification failed', { requestId, mode, token: token ? 'present' : 'missing' })
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  } catch (error) {
    logger.error('Meta webhook verification error', error, { requestId })
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  
  try {
    logger.webhook('Meta WhatsApp webhook received', 'meta', { requestId })

    const rawBody = await request.text()
    const signature = request.headers.get('x-hub-signature-256')
    const secret = process.env.META_APP_SECRET
    if (!secret || !signature || !isValidMetaSignature(rawBody, signature, secret)) {
      logger.warn('Rejected Meta webhook with invalid signature', { requestId })
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    const body = JSON.parse(rawBody)

    const provider = new MetaWhatsAppProvider()
    // Parse incoming message
    const message = await provider.parseIncomingMessage(body)
    
    if (!message) {
      logger.debug('Meta webhook: no message to process', { requestId, eventType: body.object })
      // Not a message event, could be status update or other event
      return NextResponse.json({ status: 'ok' })
    }

    const service = await createServiceSupabaseClient()
    const { data: integration } = await service
      .from('integrations')
      .select('user_id, config')
      .eq('provider', 'meta')
      .eq('is_enabled', true)
      .contains('config', { phone_number_id: message.to })
      .maybeSingle()
    if (!integration?.user_id) {
      logger.error('No enabled Meta integration matches the receiving number', undefined, { requestId })
      return NextResponse.json({ success: false, error: 'Integration not configured' }, { status: 503 })
    }

    logger.webhook('Processing incoming message', 'meta', { 
      requestId, 
      messageId: message.externalId,
      from: message.from 
    })

    // Process the message
    await new ConversationService(new MetaWhatsAppProvider(integration.config)).processIncomingMessage(message, integration.user_id)

    logger.webhook('Message processed successfully', 'meta', { requestId, messageId: message.externalId })
    return NextResponse.json({ status: 'ok' })
  } catch (error) {
    logger.error('Meta webhook processing error', error, { requestId })
    // A non-2xx response lets Meta retry transient processing failures.
    return NextResponse.json({ success: false, error: 'Processing failed' }, { status: 500 })
  }
}
