import { Twilio } from 'twilio'
import { IWhatsAppProvider, WhatsAppMessage, WebhookVerification, IncomingMessage } from './provider.interface'

export function normalizeWhatsAppAddress(value: string): string {
  const address = value.trim()
  if (!address) return address
  return address.toLowerCase().startsWith('whatsapp:') ? `whatsapp:${address.slice(address.indexOf(':') + 1)}` : `whatsapp:${address}`
}

export class TwilioWhatsAppProvider implements IWhatsAppProvider {
  private client?: Twilio
  private whatsappNumber: string

  constructor(config?: { account_sid?: string; auth_token?: string; whatsapp_number?: string }) {
    const accountSid = config?.account_sid || process.env.TWILIO_ACCOUNT_SID
    const authToken = config?.auth_token || process.env.TWILIO_AUTH_TOKEN
    const whatsappNumber = config?.whatsapp_number || process.env.TWILIO_WHATSAPP_NUMBER

    if (accountSid && authToken) this.client = new Twilio(accountSid, authToken)
    this.whatsappNumber = whatsappNumber ? normalizeWhatsAppAddress(whatsappNumber) : ''
  }

  getProviderName(): 'twilio' {
    return 'twilio'
  }

  /**
   * Send message via Twilio WhatsApp API
   */
  async sendMessage(message: WhatsAppMessage): Promise<{ success: boolean; externalId?: string; error?: string }> {
    try {
      if (!this.client || !this.whatsappNumber) return { success: false, error: 'Twilio credentials are not configured' }
      const response = await this.client.messages.create({
        from: this.whatsappNumber,
        to: normalizeWhatsAppAddress(message.to),
        body: message.content,
        ...(message.messageType !== 'text' && message.mediaUrl && {
          mediaUrl: [message.mediaUrl],
        }),
      })

      return {
        success: true,
        externalId: response.sid,
      }
    } catch (error: any) {
      console.error('Error sending Twilio WhatsApp message:', error)
      return {
        success: false,
        error: [error.code, error.message].filter(Boolean).join(': ') || 'Twilio delivery failed',
      }
    }
  }

  // testing
  // async sendMessage(message: WhatsAppMessage): Promise<{ success: boolean; externalId?: string; error?: string }> {
  //   // DEV BYPASS: Log to console instead of using Twilio credits
  //   if (process.env.NODE_ENV === 'development') {
  //     console.log(`\n--- [MOCK WHATSAPP OUTBOUND] ---`);
  //     console.log(`To: ${message.to}`);
  //     console.log(`Content: ${message.content}`);
  //     console.log(`---------------------------------\n`);
  //     return {
  //       success: true,
  //       externalId: `mock_sid_${Math.random().toString(36).substring(7)}`,
  //     }
  //   }
  //   try {
  //     if (!this.client || !this.whatsappNumber) return { success: false, error: 'Twilio credentials are not configured' }
  //     const response = await this.client.messages.create({
  //       from: this.whatsappNumber,
  //       to: normalizeWhatsAppAddress(message.to),
  //       body: message.content,
  //       ...(message.messageType !== 'text' && message.mediaUrl && {
  //         mediaUrl: [message.mediaUrl],
  //       }),
  //     })
  //     return {
  //       success: true,
  //       externalId: response.sid,
  //     }
  //   } catch (error: any) {
  //     console.error('Error sending Twilio WhatsApp message:', error)
  //     return {
  //       success: false,
  //       error: [error.code, error.message].filter(Boolean).join(': ') || 'Twilio delivery failed',
  //     }
  //   }
  // }



  /**
   * Verify webhook (Twilio doesn't use verification tokens like Meta)
   */
  async verifyWebhook(verification: WebhookVerification): Promise<boolean> {
    // Twilio uses signature validation instead
    return true
  }

  /**
   * Parse incoming webhook message
   */
  async parseIncomingMessage(payload: any): Promise<IncomingMessage | null> {
    try {
      const from = payload.From
      const to = payload.To
      const body = payload.Body
      const messageSid = payload.MessageSid
      const numMedia = parseInt(payload.NumMedia || '0')

      let content = body
      let messageType = 'text'

      if (numMedia > 0) {
        const mediaContentType = payload.MediaContentType0 || ''
        if (mediaContentType.startsWith('image/')) {
          messageType = 'image'
          content = body || '[Image]'
        } else if (mediaContentType.startsWith('video/')) {
          messageType = 'video'
          content = body || '[Video]'
        } else if (mediaContentType.startsWith('audio/')) {
          messageType = 'audio'
          content = body || '[Audio]'
        } else {
          messageType = 'document'
          content = body || '[Document]'
        }
      }

      return {
        from,
        to,
        content,
        messageType,
        externalId: messageSid,
        timestamp: new Date().toISOString(),
        metadata: {
          numMedia,
          mediaUrl: numMedia > 0 ? payload.MediaUrl0 : undefined,
        },
      }
    } catch (error) {
      console.error('Error parsing Twilio webhook message:', error)
      return null
    }
  }

  /**
   * Get message status
   */
  async getMessageStatus(messageId: string): Promise<{ messageId: string; status: string; timestamp: string } | null> {
    try {
      if (!this.client) return null
      const message = await this.client.messages(messageId).fetch()

      return {
        messageId: message.sid,
        status: message.status,
        timestamp: message.dateUpdated.toISOString(),
      }
    } catch (error) {
      console.error('Error getting Twilio message status:', error)
      return null
    }
  }
}
