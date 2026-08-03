import { safeNextPath } from '@/lib/auth'

describe('safeNextPath', () => {
  it('keeps local application paths', () => expect(safeNextPath('/dashboard/customers?x=1')).toBe('/dashboard/customers?x=1'))
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', null])('rejects unsafe redirect %s', value => {
    expect(safeNextPath(value)).toBe('/dashboard')
  })
})
