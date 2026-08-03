import { ResourcePage } from '@/components/resource-page'

export default function AppointmentsPage() {
  return <ResourcePage title="Appointments" endpoint="/api/appointments" collectionKey="appointments"
    description="Coordinate customer meetings and keep every follow-up tied to its conversation."
    columns={['title', 'appointment_date', 'start_time', 'end_time', 'status']}
    fields={[
      { name: 'customer_id', label: 'Customer', required: true, relation: { endpoint: '/api/customers', collectionKey: 'customers', labelKey: 'name', secondaryKey: 'phone_number' } },
      { name: 'conversation_id', label: 'Conversation', required: true, relation: { endpoint: '/api/conversations', collectionKey: 'conversations', labelKey: 'channel', secondaryKey: 'status' } },
      { name: 'title', label: 'Title', required: true },
      { name: 'appointment_date', label: 'Date', type: 'date', required: true },
      { name: 'start_time', label: 'Start', type: 'time', required: true },
      { name: 'end_time', label: 'End', type: 'time', required: true },
      { name: 'notes', label: 'Notes', multiline: true },
    ]} />
}
