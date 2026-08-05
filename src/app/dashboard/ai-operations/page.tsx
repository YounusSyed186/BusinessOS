import {ResourcePage} from '@/components/resource-page'
export default function Page(){return <ResourcePage title="AI processing operations" endpoint="/api/admin/ai-operations" collectionKey="ai_operations" columns={['created_at','operation_type','status','duration_ms','error_message']} fields={[]} canDelete={false} canEdit={false} emptyMessage="Long-running AI operations will appear here."/>}
