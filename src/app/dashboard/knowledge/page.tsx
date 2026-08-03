import { ResourcePage } from '@/components/resource-page'

export default function KnowledgePage() {
  return <ResourcePage title="Knowledge" endpoint="/api/knowledge" collectionKey="documents"
    description="Ground every AI answer in trusted business content, files, and approved websites."
    emptyMessage="Add a trusted source so your assistant can answer accurately and hand off when evidence is missing."
    canEdit={false}
    columns={['title', 'source_type', 'status', 'error_message', 'created_at']}
    fields={[
      { name: 'title', label: 'Title', required: true },
      { name: 'source_type', label: 'Source type', options: ['text', 'faq', 'manual', 'website', 'pdf', 'document'], required: true },
      { name: 'source_url', label: 'Website URL', type: 'url', visibleFor: { field: 'source_type', values: ['website'] } },
      { name: 'content', label: 'Knowledge content', multiline: true, visibleFor: { field: 'source_type', values: ['text', 'faq', 'manual'] }, hint: 'Use clear, factual content. The assistant will cite this source when answering.' },
      { name: 'file', label: 'Source file', type: 'file', visibleFor: { field: 'source_type', values: ['pdf', 'document'] }, hint: 'PDF, DOCX, or text up to 10 MB.' },
    ]} />
}
