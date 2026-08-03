export function safeNextPath(value: string | null | undefined, fallback = '/dashboard') {
  if (!value || !value.startsWith('/dashboard') || value.startsWith('//') || value.includes('\\')) return fallback
  return value
}
