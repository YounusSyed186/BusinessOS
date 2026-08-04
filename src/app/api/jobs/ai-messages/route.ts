import { NextResponse } from 'next/server'
import { processAIMessageBatch } from '@/lib/services/ai/ai-message.processor'

export const maxDuration = 60

export async function POST(request: Request) {
  const authorization = request.headers.get('authorization')
  const secret = process.env.AI_JOB_WORKER_SECRET || process.env.CRON_SECRET
  if (!secret || authorization !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await processAIMessageBatch(5))
}

export const GET = POST
