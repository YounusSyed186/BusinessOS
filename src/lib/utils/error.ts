export type NormalizedError = {
  name?: string
  message: string
  stack?: string
  code?: string | number
  details?: unknown
  hint?: unknown
  status?: string | number
  statusCode?: string | number
  cause?: unknown
  [key: string]: unknown
}

export function normalizeError(error: unknown): NormalizedError {
  if (error instanceof Error) {
    const properties = Object.fromEntries(
      Object.getOwnPropertyNames(error).map(key => [
        key,
        (error as unknown as Record<string, unknown>)[key],
      ])
    )
    return {
      ...properties,
      name: error.name,
      message: error.message || 'Unknown error',
      stack: error.stack,
      cause: normalizeCause(error.cause),
    }
  }

  if (typeof error === 'object' && error !== null) {
    const properties = { ...(error as Record<string, unknown>) }
    return {
      ...properties,
      message: typeof properties.message === 'string' && properties.message
        ? properties.message
        : 'Unknown error',
      cause: normalizeCause(properties.cause),
    }
  }

  return { message: String(error) }
}

export function errorMessage(prefix: string, error: unknown) {
  const normalized = normalizeError(error)
  return [
    prefix,
    normalized.message,
    normalized.details,
    normalized.hint,
    normalized.code,
  ].filter(value => value !== undefined && value !== null && value !== '').join(' | ')
}

function normalizeCause(cause: unknown): unknown {
  if (cause === undefined) return undefined
  if (cause instanceof Error || (typeof cause === 'object' && cause !== null)) {
    return normalizeError(cause)
  }
  return cause
}
