import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { logger } from '@/lib/utils/logger'

export function apiSuccess<T>(data: T, status = 200, requestId = crypto.randomUUID()) {
  return NextResponse.json({ success: true, data, requestId }, {
    status,
    headers: { 'x-request-id': requestId },
  })
}

export function apiFailure(error: string, status: number, details?: unknown, requestId = crypto.randomUUID()) {
  return NextResponse.json({ success: false, error, ...(details ? { details } : {}), requestId }, {
    status,
    headers: { 'x-request-id': requestId },
  })
}

export function handleApiError(error: unknown, context: string, requestId = crypto.randomUUID()) {
  if (error instanceof ZodError) {
    return apiFailure('Validation failed', 400, error.flatten(), requestId)
  }
  if (error instanceof SyntaxError) {
    return apiFailure('Malformed JSON body', 400, undefined, requestId)
  }
  logger.error(`API request failed: ${context}`, error, { requestId })
  return apiFailure('Internal server error', 500, undefined, requestId)
}
