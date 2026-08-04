import { buildDeduplicatedHistory, buildSystemPrompt, compactBusinessContext } from '@/lib/services/ai/prompt-builder.service'
import { knowledgeRetrievalDecision } from '@/lib/services/ai/rag.service'
import { withTimeout } from '@/lib/services/ai/pipeline-timing'

describe('AI pipeline helpers', () => {
  const current = { id: '2', sender_type: 'customer', content: 'Price?', created_at: '2026-01-02T00:00:00Z' }

  it('deduplicates the current message, sorts history, maps roles, and applies the limit', () => {
    const history = buildDeduplicatedHistory([
      current,
      { id: '1', sender_type: 'ai', content: 'Hello', created_at: '2026-01-01T00:00:00Z' },
      { ...current, content: 'Price?' },
    ], current, 2)
    expect(history).toEqual([{ role: 'assistant', content: 'Hello' }, { role: 'user', content: 'Price?' }])
    expect(history.filter(item => item.content === 'Price?')).toHaveLength(1)
  })

  it('handles empty history and keeps the current message once', () => {
    expect(buildDeduplicatedHistory([], current, 10)).toEqual([{ role: 'user', content: 'Price?' }])
  })

  it('removes internal and empty business fields from the prompt', () => {
    const compact = compactBusinessContext({ id: 'secret-id', ai_name: 'Ava', ai_personality: null }, { business_name: 'Shop', created_at: 'private', website: '' })
    const prompt = buildSystemPrompt(compact, '')
    expect(prompt).toContain('businessName: Shop')
    expect(prompt).not.toContain('secret-id')
    expect(prompt).not.toContain('created_at')
  })

  it.each(['hi', 'Thank you!', 'haan'])('skips RAG for acknowledgement %s', message => {
    expect(knowledgeRetrievalDecision(message, true).use).toBe(false)
  })

  it('uses RAG for a business pricing question', () => {
    expect(knowledgeRetrievalDecision('How much does your premium service cost?', true).use).toBe(true)
  })

  it('clears timeout behavior after success and rejects slow operations', async () => {
    await expect(withTimeout(Promise.resolve('ok'), 50, 'test')).resolves.toBe('ok')
    await expect(withTimeout(new Promise(resolve => setTimeout(resolve, 30)), 1, 'test')).rejects.toThrow('timed out')
  })
})
