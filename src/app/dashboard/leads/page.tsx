import { ResourcePage } from '@/components/resource-page'

export default function LeadsPage() {
  return <ResourcePage title="Leads" endpoint="/api/leads" collectionKey="leads"
    description="Qualify opportunities, capture intent, and focus on the conversations most likely to convert."
    columns={['status', 'customer_id', 'requirement', 'budget', 'timeline', 'score']}
    fields={[
      { name: 'customer_id', label: 'Customer', required: true, relation: { endpoint: '/api/customers', collectionKey: 'customers', labelKey: 'name', secondaryKey: 'phone_number' } },
      { name: 'conversation_id', label: 'Conversation', required: true, relation: { endpoint: '/api/conversations', collectionKey: 'conversations', labelKey: 'channel', secondaryKey: 'status' } },
      { name: 'requirement', label: 'Requirement', multiline: true },
      { name: 'budget', label: 'Budget' },
      { name: 'timeline', label: 'Timeline' },
    ]} />
}
