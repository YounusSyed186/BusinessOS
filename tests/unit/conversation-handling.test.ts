import {
  HUMAN_TAKEOVER_TIMEOUT_MS,
  humanTakeoverDeadline,
  shouldResumeAI,
} from '@/lib/conversation-handling'

describe('human takeover timeout', () => {
  const now = new Date('2026-08-03T10:00:00.000Z')

  it('creates a deadline 30 minutes in the future', () => {
    expect(humanTakeoverDeadline(now)).toBe('2026-08-03T10:30:00.000Z')
    expect(HUMAN_TAKEOVER_TIMEOUT_MS).toBe(30 * 60 * 1000)
  })

  it('does not resume AI before the deadline', () => {
    expect(shouldResumeAI('human', '2026-08-03T10:30:00.000Z', now)).toBe(false)
  })

  it('resumes AI at or after the deadline', () => {
    expect(shouldResumeAI('human', '2026-08-03T10:00:00.000Z', now)).toBe(true)
    expect(shouldResumeAI('human', '2026-08-03T09:59:59.000Z', now)).toBe(true)
  })

  it('treats legacy or invalid human deadlines as expired', () => {
    expect(shouldResumeAI('human', null, now)).toBe(true)
    expect(shouldResumeAI('human', 'invalid', now)).toBe(true)
  })

  it('never changes conversations already assigned to AI', () => {
    expect(shouldResumeAI('ai', null, now)).toBe(false)
  })
})
