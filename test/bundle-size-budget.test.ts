// @vitest-environment node
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_BUDGET,
  evaluateBudget,
  loadBudgetConfig,
  measureStaticAssets,
  normalizeAssetBucket,
} from '../scripts/bundle-size.mjs'

describe('bundle-size budget enforcement (#826)', () => {
  it('loads default thresholds and accepts valid env overrides while ignoring invalid values', () => {
    expect(loadBudgetConfig({})).toEqual(DEFAULT_BUDGET)

    const custom = loadBudgetConfig({
      BUNDLE_MAX_RELATIVE_INCREASE: '0.08',
      BUNDLE_MIN_ABSOLUTE_INCREASE_BYTES: '20480',
      BUNDLE_MAX_ROUTE_RELATIVE_INCREASE: '0.15',
      BUNDLE_MIN_ROUTE_INCREASE_BYTES: '8192',
      BUNDLE_MAX_TOTAL_GZIP_BYTES: '512000',
    })
    expect(custom).toEqual({
      maxRelativeIncrease: 0.08,
      minAbsoluteIncreaseBytes: 20480,
      maxRouteRelativeIncrease: 0.15,
      minRouteAbsoluteIncreaseBytes: 8192,
      maxTotalGzipBytes: 512000,
    })

    const invalid = loadBudgetConfig({
      BUNDLE_MAX_RELATIVE_INCREASE: 'not-a-number',
      BUNDLE_MIN_ABSOLUTE_INCREASE_BYTES: '-5',
    })
    expect(invalid.maxRelativeIncrease).toBe(DEFAULT_BUDGET.maxRelativeIncrease)
    expect(invalid.minAbsoluteIncreaseBytes).toBe(DEFAULT_BUDGET.minAbsoluteIncreaseBytes)
  })

  it('passes for normal small bundle fluctuations below relative or absolute thresholds', () => {
    const baseline = {
      rawBytes: 500_000,
      gzipBytes: 150_000,
      routes: { 'route:/loans': 30_000, 'route:/governance': 25_000 },
    }
    // +3 KB (+2%) total and +2 KB (+6.7%) on /loans -> safely within budget
    const smallGrowth = {
      rawBytes: 510_000,
      gzipBytes: 153_000,
      routes: { 'route:/loans': 32_000, 'route:/governance': 25_500 },
    }
    const verdict = evaluateBudget(smallGrowth, baseline, DEFAULT_BUDGET)
    expect(verdict.passed).toBe(true)
    expect(verdict.violations).toHaveLength(0)

    // +8% on a tiny 50 KB bundle (+4 KB < 10 KB absolute floor) -> passes noise floor
    const tinyBundle = evaluateBudget(
      { rawBytes: 120_000, gzipBytes: 54_000 },
      { rawBytes: 110_000, gzipBytes: 50_000 },
      DEFAULT_BUDGET
    )
    expect(tinyBundle.passed).toBe(true)
  })

  it('fails CI when total gzip size regresses past both relative and absolute budgets', () => {
    const baseline = { rawBytes: 500_000, gzipBytes: 150_000 }
    // +15 KB (+10%) -> exceeds 5% AND 10 KB
    const regressed = { rawBytes: 560_000, gzipBytes: 165_000 }
    const verdict = evaluateBudget(regressed, baseline, DEFAULT_BUDGET)
    expect(verdict.passed).toBe(false)
    expect(verdict.violations[0]).toMatch(/Gzip size grew 10\.0%/)
  })

  it('fails CI when a single route bucket regresses past the per-route threshold even if total stays flat', () => {
    const baseline = {
      rawBytes: 600_000,
      gzipBytes: 200_000,
      routes: { 'route:/loans': 40_000, 'route:/treasury': 80_000 },
    }
    // /loans grew +8 KB (+20%), while /treasury shrank -8 KB so total delta is 0
    const routeBloated = {
      rawBytes: 600_000,
      gzipBytes: 200_000,
      routes: { 'route:/loans': 48_000, 'route:/treasury': 72_000 },
    }
    const verdict = evaluateBudget(routeBloated, baseline, DEFAULT_BUDGET)
    expect(verdict.passed).toBe(false)
    expect(verdict.routeRegressions).toHaveLength(1)
    expect(verdict.routeRegressions[0].bucket).toBe('route:/loans')
    expect(verdict.violations[0]).toMatch(/route:\/loans/)
  })

  it('fails when total gzip exceeds an optional hard ceiling even without a baseline', () => {
    const verdict = evaluateBudget({ rawBytes: 900_000, gzipBytes: 300_000 }, null, {
      ...DEFAULT_BUDGET,
      maxTotalGzipBytes: 250_000,
    })
    expect(verdict.passed).toBe(false)
    expect(verdict.violations[0]).toMatch(/hard ceiling/)
  })

  it('measures static assets and groups them into hash-stable route buckets', () => {
    const dir = mkdtempSync(join(tmpdir(), 'ourdao-bundle-'))
    try {
      mkdirSync(join(dir, 'chunks/app/loans'), { recursive: true })
      mkdirSync(join(dir, 'css'), { recursive: true })
      writeFileSync(
        join(dir, 'chunks/app/loans/page-abc123.js'),
        'console.log("loans");'.repeat(200)
      )
      writeFileSync(join(dir, 'css/app-def456.css'), 'body { color: red; }'.repeat(100))
      writeFileSync(join(dir, 'chunks/app/loans/page-abc123.js.map'), '{"version":3}')

      const measured = measureStaticAssets(dir)
      expect(measured.fileCount).toBe(2)
      expect(measured.rawBytes).toBeGreaterThan(0)
      expect(measured.gzipBytes).toBeGreaterThan(0)
      expect(measured.routes['route:/loans']).toBeGreaterThan(0)
      expect(measured.routes['css/*.css']).toBeGreaterThan(0)
      expect(normalizeAssetBucket('chunks/app/page-123.js')).toBe('route:/')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
