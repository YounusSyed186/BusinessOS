import { createServiceSupabaseClient } from '@/lib/supabase/server'
import { IncomingMessage } from '@/lib/services/whatsapp/provider.interface'
import { measureStage, PipelineMetadata } from '@/lib/services/ai/pipeline-timing'

export interface AIMessageJobPayload {
  provider: 'twilio' | 'meta'; providerMessageId: string; businessId: string; conversationId: string; messageId: string; requestId: string
}

export async function storeAndEnqueueAIMessage(message: IncomingMessage, provider: 'twilio' | 'meta', requestId: string) {
  const supabase = await createServiceSupabaseClient()
  const metadata: PipelineMetadata = { requestId, provider, messageId: message.externalId }
  return measureStage('store_incoming_message', async () => measureStage('enqueue_ai_job', async () => {
    const { data, error } = await supabase.rpc('ingest_and_enqueue_ai_message', {
      p_phone_number: message.from, p_external_message_id: message.externalId, p_provider: provider,
      p_message_type: message.messageType, p_content: message.content, p_metadata: message.metadata || {}, p_request_id: requestId,
    }).single()
    if (error || !data) throw new Error(`Inbound queue transaction failed: ${error?.message || 'empty result'}`)
    return data as { is_duplicate: boolean; conversation: Record<string, unknown>; message: Record<string, unknown>; job: Record<string, unknown> | null }
  }, metadata), metadata)
}

