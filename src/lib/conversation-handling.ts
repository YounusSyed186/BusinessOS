export const HUMAN_TAKEOVER_TIMEOUT_MS = 30 * 60 * 1000

export function humanTakeoverDeadline(now = new Date()): string {
  return new Date(now.getTime() + HUMAN_TAKEOVER_TIMEOUT_MS).toISOString()
}

export function shouldResumeAI(
  handlingMode: string,
  humanTakeoverUntil: string | null | undefined,
  now = new Date()
): boolean {
  if (handlingMode !== 'human') return false
  if (!humanTakeoverUntil) return true
  const deadline = new Date(humanTakeoverUntil).getTime()
  return !Number.isFinite(deadline) || deadline <= now.getTime()
}
