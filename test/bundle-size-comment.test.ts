import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatBundleSizeComment, readMeasurement } from '../scripts/bundle-size-comment.mjs'

describe('bundle-size PR comment', () => {
  it('reports before, after, and per-route changes', () => {
    const report = formatBundleSizeComment(
      {
        gzipBytes: 1200,
        routes: { 'route:/loans': 10240, 'route:/retired': 5120 },
      },
      {
        gzipBytes: 1400,
        routes: { 'route:/loans': 12288, 'route:/new': 4096 },
      }
    )

    expect(report).toContain('| `route:/loans` | 10.0 KB | 12.0 KB | +2.0 KB |')
    expect(report).toContain('| `route:/new` | — | 4.0 KB | new |')
    expect(report).toContain('| `route:/retired` | 5.0 KB | — | removed |')
  })

  it('clearly reports missing build data or baseline data', () => {
    expect(formatBundleSizeComment(null, null)).toContain('unavailable for this CI run')
    expect(
      formatBundleSizeComment(null, { gzipBytes: 1200, routes: { 'route:/': 1200 } })
    ).toContain('No `main` baseline was available')
  })

  it('rejects unsafe route names and malformed measurement data', () => {
    const directory = mkdtempSync(join(tmpdir(), 'ourdao-bundle-comment-'))
    try {
      writeFileSync(
        join(directory, 'bundle-size-current.json'),
        JSON.stringify({ gzipBytes: 10, routes: { '| @everyone': 10 } })
      )
      expect(() => readMeasurement(directory, 'bundle-size-current.json')).toThrow(
        'invalid route bucket'
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  })
})
