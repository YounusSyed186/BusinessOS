import { IWhatsAppProvider } from './provider.interface'
import { MetaWhatsAppProvider } from './meta.provider'
import { TwilioWhatsAppProvider } from './twilio.provider'

export class WhatsAppProviderFactory {
  /**
   * Get WhatsApp provider instance based on provider type
   */
  static getProvider(providerType: 'meta' | 'twilio'): IWhatsAppProvider {
    switch (providerType) {
      case 'meta':
        return new MetaWhatsAppProvider()
      case 'twilio':
        return new TwilioWhatsAppProvider()
      default:
        throw new Error(`Unsupported WhatsApp provider: ${providerType}`)
    }
  }

  /**
   * Get provider from integration config
   */
  static getProviderFromIntegration(integration: any): IWhatsAppProvider {
    if (!integration || !integration.is_enabled || !integration.config) {
      throw new Error('Integration not enabled or not connected')
    }

    switch (integration.provider) {
      case 'meta': return new MetaWhatsAppProvider(integration.config)
      case 'twilio': return new TwilioWhatsAppProvider(integration.config)
      default: throw new Error(`Unsupported WhatsApp provider: ${integration.provider}`)
    }
  }
}
