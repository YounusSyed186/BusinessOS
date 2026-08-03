import { ResourcePage } from '@/components/resource-page'

export default function CustomersPage() {
  return <ResourcePage title="Customers" endpoint="/api/customers" collectionKey="customers"
    description="A unified view of every customer, their contact details, and relationship status."
    columns={['name', 'phone_number', 'email', 'lead_status', 'lead_score']}
    fields={[
      { name: 'name', label: 'Name' },
      { name: 'phone_number', label: 'Phone number', type: 'tel', required: true },
      { name: 'email', label: 'Email', type: 'email' },
      { name: 'notes', label: 'Notes', multiline: true, hint: 'Add context that helps your team and AI assistant.' },
    ]} />
}
