import { NextResponse } from 'next/server'
import { TwilioWhatsAppProvider } from '@/lib/services/whatsapp/twilio.provider'
import { ConversationService } from '@/lib/services/conversation.service'
import { logger } from '@/lib/utils/logger'
import { validateRequest } from 'twilio'
import { createServiceSupabaseClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  const requestId = Math.random().toString(36).substring(7)
  
  try {
    logger.webhook('Twilio WhatsApp webhook received', 'twilio', { requestId })

    const formData = await request.formData()
    const payload: any = {}
    
    // Convert FormData to object
    formData.forEach((value, key) => {
      payload[key] = value
    })
    const signature = request.headers.get('x-twilio-signature') || ''
    const authToken = process.env.TWILIO_AUTH_TOKEN || ''
    if (!authToken || !validateRequest(authToken, signature, request.url, payload)) {
      logger.warn('Rejected Twilio webhook with invalid signature', { requestId })
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }

    const provider = new TwilioWhatsAppProvider()
    // Parse incoming message
    const message = await provider.parseIncomingMessage(payload)
    
    if (!message) {
      logger.debug('Twilio webhook: no message to process', { requestId })
      return NextResponse.json({ status: 'ok' })
    }

    const service = await createServiceSupabaseClient()
    const { data: integration } = await service
      .from('integrations')
      .select('user_id, config')
      .eq('provider', 'twilio')
      .eq('is_enabled', true)
      .contains('config', { whatsapp_number: message.to })
      .maybeSingle()
    if (!integration?.user_id) {
      logger.error('No enabled Twilio integration matches the receiving number', undefined, { requestId })
      return NextResponse.json({ success: false, error: 'Integration not configured' }, { status: 503 })
    }

    logger.webhook('Processing incoming message', 'twilio', { 
      requestId, 
      messageId: message.externalId,
      from: message.from 
    })

    // Process the message
    await new ConversationService(new TwilioWhatsAppProvider(integration.config)).processIncomingMessage(message, integration.user_id)

    logger.webhook('Message processed successfully', 'twilio', { requestId, messageId: message.externalId })

    // Return empty TwiML response
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Message></Message>
</Response>`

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
