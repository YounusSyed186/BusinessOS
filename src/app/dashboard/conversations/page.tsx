import { ResourcePage } from '@/components/resource-page'

export default function ConversationsPage() {
  return <ResourcePage title="Conversations" endpoint="/api/conversations" collectionKey="conversations"
    description="Monitor customer messages, AI handoffs, and live support from a single inbox."
    columns={['customer_id', 'channel', 'provider', 'status', 'handling_mode', 'last_message_at']}
    canDelete={false}
    detailBase="/dashboard/conversations"
    fields={[
      { name: 'customer_id', label: 'Customer', required: true, relation: { endpoint: '/api/customers', collectionKey: 'customers', labelKey: 'name', secondaryKey: 'phone_number' } },
      { name: 'channel', label: 'Channel', options: ['whatsapp', 'instagram', 'messenger', 'telegram', 'website'], required: true },
      { name: 'provider', label: 'Provider', options: ['meta', 'twilio'], required: true },
    ]} />
}
