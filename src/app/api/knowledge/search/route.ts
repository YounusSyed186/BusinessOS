import { NextResponse } from 'next/server'
import { createServerSupabaseClient, createServiceSupabaseClient } from '@/lib/supabase/server'
import { knowledgeSearchSchema } from '@/lib/utils/validation'
import { EmbeddingService } from '@/lib/services/ai/embedding.service'

export async function POST(request: Request) {
  try {
    const supabase = await createServerSupabaseClient()
    const { data: { user }, error: authError } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 })
    }
    const service = await createServiceSupabaseClient()

    const body = await request.json()
    const { query, match_count = 5, match_threshold = 0.7 } = knowledgeSearchSchema.parse(body)

    // Generate embedding for the query
    const embeddingService = new EmbeddingService()
    const queryEmbedding = await embeddingService.generateEmbedding(query)

    // Search vector database using RPC function
    const { data: results, error } = await service.rpc('match_knowledge_chunks', {
      query_embedding: queryEmbedding,
      match_threshold,
      match_count,
      match_user_id: user.id,
    })

    if (error) {
      console.error('Error searching knowledge base:', error)
      return NextResponse.json({ success: false, error: 'Search failed' }, { status: 500 })
    }

    return NextResponse.json({ 
      success: true, 
      data: results || []
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ success: false, error: 'Validation failed', details: error.message }, { status: 400 })
    }
    console.error('Error in knowledge search:', error)
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 })
  }
}
