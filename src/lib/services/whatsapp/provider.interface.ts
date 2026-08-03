export interface WhatsAppMessage {
  to: string
  content: string
  messageType: 'text' | 'image' | 'document' | 'audio' | 'video'
  mediaUrl?: string
}

export interface WebhookVerification {
  mode: string
  token: string
  challenge: string
}

export interface IncomingMessage {
  from: string
  to: string
  content: string
  messageType: string
  externalId: string
  timestamp: string
  metadata?: Record<string, any>
}

export interface MessageStatus {
  messageId: string
  status: string
  timestamp: string
}

export interface IWhatsAppProvider {
  /**
   * Send a message
   */
  sendMessage(message: WhatsAppMessage): Promise<{ success: boolean; externalId?: string; error?: string }>

  /**
   * Verify webhook
   */
  verifyWebhook(verification: WebhookVerification): Promise<boolean>

  /**
   * Parse incoming webhook message
   */
  parseIncomingMessage(payload: any): Promise<IncomingMessage | null>

  /**
   * Get message status
   */
  getMessageStatus(messageId: string): Promise<MessageStatus | null>

  /**
   * Get provider name
   */
  getProviderName(): 'meta' | 'twilio'
}