import type { MetadataRoute } from 'next'

/**
 * Builds the robots.txt rules served at /robots.txt.
 *
 * Reads: the NEXT_PUBLIC_SITE_URL environment variable (optional; falls back
 * to http://localhost:3000). It is the only input.
 *
 * Writes: nothing. Returns a MetadataRoute.Robots object with
 *   - rules: one rule for userAgent '*' that allows '/' and disallows '/api/'
 *     plus the member-only (app) routes
 *   - sitemap: `${siteUrl}/sitemap.xml`
 *
 * Errors: none. The function does not throw; an unset variable uses the fallback.
 */
const MEMBER_ONLY_ROUTES = [
  '/admin',
  '/dashboard',
  '/governance',
  '/loans',
  '/members',
  '/treasury',
]

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/api/', ...MEMBER_ONLY_ROUTES],
    },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
