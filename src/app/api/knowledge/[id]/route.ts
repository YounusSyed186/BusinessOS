import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'

const idSchema = z.string().uuid()

export async function DELETE(_request: Request, { params }: { params: { id: string } }) {
  const parsed = idSchema.safeParse(params.id)
  if (!parsed.success) return NextResponse.json({ success: false, error: 'Invalid document ID' }, { status: 400 })
  const supabase = await createServerSupabaseClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
  const service = await createServiceSupabaseClient()
  const { data: document } = await service.from('knowledge_documents').select('id,file_path').eq('id', params.id).eq('user_id', user.id).maybeSingle()
  if (!document) return NextResponse.json({ success: false, error: 'Document not found' }, { status: 404 })
  const { error } = await service.from('knowledge_documents').delete().eq('id', params.id).eq('user_id', user.id)
  if (error) return NextResponse.json({ success: false, error: 'Unable to delete document' }, { status: 500 })
  if (document.file_path) await service.storage.from('knowledge-documents').remove([document.file_path])
  return NextResponse.json({ success: true, message: 'Document deleted' })
}
