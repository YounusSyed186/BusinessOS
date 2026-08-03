import { NextResponse } from 'next/server'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { createKnowledgeDocumentSchema, paginationSchema } from '@/lib/utils/validation'
import { AIOrchestrator } from '@/lib/services/ai/orchestrator.service'
import { logger } from '@/lib/utils/logger'
import { errorMessage, normalizeError } from '@/lib/utils/error'

export async function GET(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    const readClient = await createServiceSupabaseClient()

    const { searchParams } = new URL(request.url)
    const { page, limit } = paginationSchema.parse({
      page: searchParams.get('page'),
      limit: searchParams.get('limit'),
    })

    const from = (page - 1) * limit
    const to = from + limit - 1

    const { data: documents, error, count } = await readClient
      .from('knowledge_documents')
      .select('*', { count: 'exact' })
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(from, to)

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 })
    }

    return NextResponse.json({
      success: true,
      data: documents,
      pagination: {
        page,
        limit,
        total: count || 0,
        totalPages: Math.ceil((count || 0) / limit),
      },
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  let documentId: string | undefined
  let userId: string | undefined
  let writeClient: Awaited<ReturnType<typeof createServiceSupabaseClient>> | undefined

  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    userId = user.id

    const contentType = request.headers.get('content-type') || ''
    let file: File | null = null
    let body: Record<string, unknown>
    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData()
      const fileEntry = form.get('file')
      file = fileEntry instanceof File && fileEntry.size > 0 ? fileEntry : null
      body = {
        title: form.get('title'),
        source_type: form.get('source_type'),
        source_url: form.get('source_url') || undefined,
        content: form.get('content') || undefined,
      }
    } else {
      body = await request.json()
    }
    writeClient = await createServiceSupabaseClient()
    const validatedData = createKnowledgeDocumentSchema.parse(body)
    if (file && file.size > 10 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'File must be 10 MB or smaller' }, { status: 413 })
    }
    const allowedTypes = ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain']
    if (file && !allowedTypes.includes(file.type)) {
      return NextResponse.json({ success: false, error: 'Only PDF, DOCX, and text files are supported' }, { status: 415 })
    }
    if (['pdf', 'document'].includes(validatedData.source_type) && !file) {
      return NextResponse.json({ success: false, error: 'A file is required for this source type' }, { status: 400 })
    }
    const { data: document, error } = await writeClient
      .from('knowledge_documents')
      .insert({
        user_id: user.id,
        title: validatedData.title,
        source_type: validatedData.source_type,
        source_url: validatedData.source_url || null,
        file_path: null,
        status: 'processing',
      })
      .select()
      .single()

    if (error) {
      throw new Error(errorMessage('Failed to create knowledge document', error), { cause: error })
    }
    documentId = document.id

    const filePath = file ? `${user.id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}` : null
    if (file && filePath) {
      const { error: uploadError } = await writeClient.storage.from('knowledge-documents').upload(filePath, file, {
        contentType: file.type,
        upsert: false,
      })
      if (uploadError) {
        throw new Error(errorMessage('Failed to archive knowledge source file', uploadError), { cause: uploadError })
      }
      const { error: filePathError } = await writeClient
        .from('knowledge_documents')
        .update({ file_path: filePath })
        .eq('id', document.id)
        .eq('user_id', user.id)
      if (filePathError) {
        throw new Error(errorMessage('Failed to save knowledge source file path', filePathError), { cause: filePathError })
      }
      document.file_path = filePath
    }

    const buffer = file ? Buffer.from(await file.arrayBuffer()) :
      validatedData.content ? Buffer.from(validatedData.content, 'utf8') : undefined
    await new AIOrchestrator().processDocument(
      user.id,
      document.id,
      validatedData.source_type,
      validatedData.source_url,
      buffer
    )
    document.status = 'completed'
    document.error_message = null

    return NextResponse.json({ success: true, data: document }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    const normalizedError = normalizeError(error)
    if (documentId && userId && writeClient) {
      const { error: failureUpdateError } = await writeClient
        .from('knowledge_documents')
        .update({
          status: 'failed',
          error_message: normalizedError.message.slice(0, 500),
          updated_at: new Date().toISOString(),
        })
        .eq('id', documentId)
        .eq('user_id', userId)
      if (failureUpdateError) {
        normalizedError.failureStatusUpdate = normalizeError(failureUpdateError)
      }
    }
    logger.error('Knowledge document creation failed', normalizedError, { documentId, userId })
    return NextResponse.json({
      success: false,
      error: normalizedError.message || 'Knowledge document processing failed',
      details: normalizedError,
    }, { status: 500 })
  }
}
