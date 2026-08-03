import axios from 'axios'
import { IWhatsAppProvider, WhatsAppMessage, WebhookVerification, IncomingMessage } from './provider.interface'

export class MetaWhatsAppProvider implements IWhatsAppProvider {
  private accessToken: string
  private phoneNumberId: string
  private apiVersion: string

  constructor(config?: { access_token?: string; phone_number_id?: string }) {
    this.accessToken = config?.access_token || process.env.META_ACCESS_TOKEN || ''
    this.phoneNumberId = config?.phone_number_id || process.env.META_PHONE_NUMBER_ID || ''
    this.apiVersion = process.env.META_API_VERSION || 'v18.0'
  }

  getProviderName(): 'meta' {
    return 'meta'
  }

  /**
   * Send message via Meta WhatsApp API
   */
  async sendMessage(message: WhatsAppMessage): Promise<{ success: boolean; externalId?: string; error?: string }> {
    try {
      if (!this.accessToken || !this.phoneNumberId) return { success: false, error: 'Meta credentials are not configured' }
      const url = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`

      const payload: any = {
        messaging_product: 'whatsapp',
        to: message.to.replace('whatsapp:', ''),
        type: message.messageType,
      }

      if (message.messageType === 'text') {
        payload.text = { body: message.content }
      } else if (message.messageType === 'image' && message.mediaUrl) {
        payload.image = { link: message.mediaUrl }
      } else if (message.messageType === 'document' && message.mediaUrl) {
        payload.document = { link: message.mediaUrl, filename: 'document' }
      }

      const response = await axios.post(url, payload, {
        headers: {
          'Authorization': `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
      })

      if (response.data && response.data.messages) {
        return {
          success: true,
          externalId: response.data.messages[0].id,
        }
      }

      return { success: false, error: 'Invalid response from Meta API' }
    } catch (error: any) {
      console.error('Error sending Meta WhatsApp message:', error)
      return {
        success: false,
        error: error.response?.data?.error?.message || error.message,
      }
    }
  }

  /**
   * Verify webhook
   */
  async verifyWebhook(verification: WebhookVerification): Promise<boolean> {
    const verifyToken = process.env.META_VERIFY_TOKEN
    return verification.mode === 'subscribe' && verification.token === verifyToken
  }

  /**
   * Parse incoming webhook message
   */
  async parseIncomingMessage(payload: any): Promise<IncomingMessage | null> {
    try {
      const entry = payload.entry?.[0]
      const changes = entry?.changes?.[0]
      const value = changes?.value

      if (!value || !value.messages) {
        return null
      }

      const message = value.messages[0]
      
      // Extract content based on message type
      let content = ''
      let messageType = 'text'

      if (message.type === 'text') {
        content = message.text?.body || ''
        messageType = 'text'
      } else if (message.type === 'image') {
        content = message.image?.caption || '[Image]'
        messageType = 'image'
      } else if (message.type === 'document') {
        content = message.document?.caption || '[Document]'
        messageType = 'document'
      } else if (message.type === 'audio') {
        content = '[Audio]'
        messageType = 'audio'
      } else if (message.type === 'video') {
        content = '[Video]'
        messageType = 'video'
      }

      return {
        from: `whatsapp:${message.from}`,
        // Meta identifies the receiving business number in the webhook metadata,
        // not on the individual message object.
        to: value.metadata?.phone_number_id || value.metadata?.display_phone_number || '',
        content,
        messageType,
        externalId: message.id,
        timestamp: message.timestamp,
        metadata: {
          displayName: value.contacts?.[0]?.profile?.name,
        },
      }
    } catch (error) {
      console.error('Error parsing Meta webhook message:', error)
      return null
    }
  }

  /**
   * Get message status
   */
  async getMessageStatus(messageId: string): Promise<{ messageId: string; status: string; timestamp: string } | null> {
    try {
      // Meta doesn't provide a direct status endpoint for individual messages
      // Status is received via webhook events
      return null
    } catch (error) {
      console.error('Error getting message status:', error)
      return null
    }
  }
}
