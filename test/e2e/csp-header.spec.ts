import { test, expect } from '@playwright/test'

/**
 * Issue #808: Add an automated test asserting the CSP header is present on every response.
 *
 * The CSP header is set in src/proxy.ts but nothing in the test suite verifies it's
 * actually attached to responses, so a future refactor of the config could silently drop
 * it with no test failure.
 *
 * This test asserts the CSP header is present and contains the expected key directives
 * on representative routes. It does not need to assert every directive, just the presence
 * of the header and its key directives.
 */

test.describe('CSP Header Presence (#808)', () => {
  const routes = ['/', '/register', '/dashboard', '/loans', '/governance', '/treasury', '/members']

  for (const route of routes) {
    test(`CSP header is present on ${route}`, async ({ page }) => {
      const response = await page.goto(route, { waitUntil: 'domcontentloaded' })
      expect(response).not.toBeNull()

      const cspHeader = response!.headers()['content-security-policy']
      expect(cspHeader, `CSP header should be present on ${route}`).toBeTruthy()

      // Assert key directives are present
      expect(cspHeader, `default-src directive missing on ${route}`).toContain("default-src 'self'")
      expect(cspHeader, `script-src directive missing on ${route}`).toContain('script-src')
      expect(cspHeader, `nonce directive missing on ${route}`).toMatch(/'nonce-[A-Za-z0-9+/=]+'/)
      expect(cspHeader, `strict-dynamic directive missing on ${route}`).toContain("'strict-dynamic'")
      expect(cspHeader, `object-src directive missing on ${route}`).toContain("object-src 'none'")
      expect(cspHeader, `frame-ancestors directive missing on ${route}`).toContain(
        "frame-ancestors 'none'"
      )
    })
  }

  test('CSP header structural directives are intact', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' })
    expect(response).not.toBeNull()

    const cspHeader = response!.headers()['content-security-policy']
    expect(cspHeader).toBeTruthy()

    // All structural directives must be present
    const requiredDirectives = [
      "default-src 'self'",
      'script-src',
      "style-src 'self' 'unsafe-inline'",
      'img-src',
      'font-src',
      'connect-src',
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      'worker-src',
      'media-src',
    ]

    for (const directive of requiredDirectives) {
      expect(cspHeader, `Required directive "${directive}" missing`).toContain(directive)
    }

    // Regression guard: script-src should NOT contain 'unsafe-inline'
    const scriptSrcDirective = cspHeader
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('script-src '))
    expect(scriptSrcDirective, 'script-src should not contain unsafe-inline').not.toContain(
      "'unsafe-inline'"
    )

    // Regression guard: img-src should NOT allow all https: origins
    const imgSrcDirective = cspHeader
      .split(';')
      .map((d) => d.trim())
      .find((d) => d.startsWith('img-src '))
    expect(imgSrcDirective, 'img-src should not allow all https: origins').not.toMatch(
      /(^img-src\s|[\s;])https:(\s|;|$)/
    )
  })

  test('Other security headers are present', async ({ page }) => {
    const response = await page.goto('/', { waitUntil: 'domcontentloaded' })
    expect(response).not.toBeNull()

    const headers = response!.headers()

    // Verify all security headers from src/proxy.ts
    expect(headers['strict-transport-security']).toBe(
      'max-age=63072000; includeSubDomains; preload'
    )
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(headers['x-frame-options']).toBe('DENY')
    expect(headers['permissions-policy']).toBe(
      'camera=(), microphone=(), geolocation=(), interest-cohort=(), browsing-topics=()'
    )
    expect(headers['cross-origin-opener-policy']).toBe('same-origin')
  })
})
