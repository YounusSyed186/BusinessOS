import { ResourcePage } from '@/components/resource-page'

export default function AppointmentsPage() {
  return <ResourcePage title="Appointments" endpoint="/api/appointments" collectionKey="appointments"
    description="Coordinate customer meetings and keep every follow-up tied to its conversation."
    detailBase="/dashboard/appointments" columns={['customer_name','customer_phone','requested_service_name','appointment_type','appointment_date','start_time','timezone','meeting_mode','status']}
    fields={[
      { name: 'customer_id', label: 'Customer', required: true, relation: { endpoint: '/api/customers', collectionKey: 'customers', labelKey: 'name', secondaryKey: 'phone_number' } },
      { name: 'conversation_id', label: 'Conversation', required: true, relation: { endpoint: '/api/conversations', collectionKey: 'conversations', labelKey: 'channel', secondaryKey: 'status' } },
      { name: 'title', label: 'Title', required: true },
      { name: 'customer_name', label: 'Customer name', required: true },
      { name: 'customer_phone', label: 'Customer phone', required: true },
      { name: 'customer_email', label: 'Customer email', type: 'email' },
      { name: 'service_id', label: 'Service', relation: { endpoint: '/api/admin/services', collectionKey: 'services', labelKey: 'name' } },
      { name: 'requested_service_name', label: 'Requested service' },
      { name: 'appointment_type', label: 'Type', options: ['consultation','discovery_call','project_discussion','support','follow_up','other'] },
      { name: 'meeting_mode', label: 'Meeting mode', options: ['online','phone','in_person'] },
      { name: 'appointment_date', label: 'Date', type: 'date', required: true },
      { name: 'start_time', label: 'Start', type: 'time', required: true },
      { name: 'end_time', label: 'End', type: 'time', required: true },
      { name: 'timezone', label: 'Timezone', required: true },
      { name: 'requirement_summary', label: 'Requirement summary', required: true, multiline: true },
      { name: 'internal_notes', label: 'Internal notes', multiline: true },
    ]} />
}
