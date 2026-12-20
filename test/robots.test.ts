import { afterEach, describe, expect, it, vi } from 'vitest'
import robots from '../src/app/robots'

function disallowList(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (Array.isArray(value)) {
    return value.flatMap((item) => (typeof item === 'string' ? [item] : []))
  }
  return []
}

describe('robots', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('disallows member-only (app) routes and API routes', () => {
    const result = robots()
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules]
    const disallowed = rules.flatMap((rule) =>
      disallowList((rule as { disallow?: unknown }).disallow)
    )

    expect(disallowed).toContain('/api/')
    expect(disallowed).toContain('/admin')
    expect(disallowed).toContain('/dashboard')
    expect(disallowed).toContain('/governance')
    expect(disallowed).toContain('/loans')
    expect(disallowed).toContain('/members')
    expect(disallowed).toContain('/treasury')
  })

  it('keeps the landing page and /register crawlable', () => {
    const result = robots()
    const rules = Array.isArray(result.rules) ? result.rules : [result.rules]
    const disallowed = rules.flatMap((rule) =>
      disallowList((rule as { disallow?: unknown }).disallow)
    )

    expect(disallowed).not.toContain('/')
    expect(disallowed).not.toContain('/register')
    for (const rule of rules) {
      expect((rule as { allow?: unknown }).allow).toBe('/')
    }
  })

  it('points the sitemap at NEXT_PUBLIC_SITE_URL', () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://example.test')
    expect(robots().sitemap).toBe('https://example.test/sitemap.xml')
  })
})
