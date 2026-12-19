import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

// Normalise CRLF so the checks hold on Windows checkouts (core.autocrlf).
const ci = readFileSync(resolve(__dirname, '../.github/workflows/ci.yml'), 'utf8').replace(
  /\r\n/g,
  '\n'
)
const statusComment = readFileSync(
  resolve(__dirname, '../.github/workflows/ci-status-comment.yml'),
  'utf8'
).replace(/\r\n/g, '\n')

// Top-level job bodies keyed by name, from `  name:` to the next one. Commented
// lines are dropped so the #143 design note doesn't count as configuration.
const jobs = Object.fromEntries(
  ci
    .split('\njobs:\n')[1]
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n')
    .split(/^ {2}(?=[\w-]+:$)/m)
    .filter(Boolean)
    .map((body) => [body.slice(0, body.indexOf(':')), body])
)

describe('CI workflow', () => {
  it('pins every action to the same version everywhere it is used (#252)', () => {
    // Actions are pinned to a commit SHA with the release in a trailing
    // `# vX.Y.Z` comment (#390); compare that release per action.
    const versions = new Map<string, Set<string>>()
    const pinned = /^\s*(?:- )?uses: ([\w./-]+)@[0-9a-f]{40}[ \t]+#[ \t]*(v\d+(?:\.\d+)*)\s*$/gm
    for (const [, action, version] of ci.matchAll(pinned)) {
      versions.set(action, (versions.get(action) ?? new Set()).add(version))
    }
    expect(versions.size).toBeGreaterThan(0)
    for (const [action, found] of versions) {
      expect([...found], action).toHaveLength(1)
    }
    // Every `uses:` must be SHA-pinned with a version comment, so none escapes the check above.
    const usesCount = [...ci.matchAll(/^\s*(?:- )?uses: /gm)].length
    expect([...ci.matchAll(pinned)]).toHaveLength(usesCount)
  })

  it('reports every status-job dependency in the PR status comment', () => {
    // Rows are matched by exact job name, never by substring (`test` would also
    // match the informational Node legs and the e2e job).
    expect(statusComment).not.toMatch(/\.includes\(key\)/)
    expect(statusComment).toContain('j.name === jobName')
    const rows = [...statusComment.matchAll(/^\s*\['[^']+', '([^']+)', '([^']+)', '[^']+'\],$/gm)]
    expect(rows.length).toBeGreaterThan(0)
    for (const [, , jobName] of rows) {
      // A row's job name must be a real job's `name:` (or its id when unnamed).
      const unnamed = Object.keys(jobs).includes(jobName)
      expect(unnamed || ci.includes(`name: ${jobName}`), jobName).toBe(true)
    }
    const needs = jobs.status.match(/needs: \[([^\]]+)\]/)![1].split(/,\s*/)
    expect(rows.map((r) => r[1]).sort()).toEqual([...needs].sort())
  })

  it.each(['test', 'build'])('runs %s on every supported Node version (#251)', (job) => {
    expect(jobs[job]).toMatch(/node: \[20, 22, 24\]/)
    expect(jobs[job]).toContain('node-version: ${{ matrix.node }}')
    // Only the Node 20 leg may fail the run; the others are informational.
    expect(jobs[job]).toContain('continue-on-error: ${{ matrix.node != 20 }}')
  })

  it.each(['lint', 'typecheck'])('keeps %s on a single Node version (#251)', (job) => {
    expect(jobs[job]).not.toContain('matrix')
  })

  it('enforces format:check in the lint job (#588)', () => {
    expect(jobs.lint).toContain('npm run format:check')
  })

  it('publishes measured route sizes in the sticky PR comment', () => {
    expect(jobs['bundle-size']).toContain('name: bundle-size-report')
    expect(jobs['bundle-size']).toContain('bundle-size-baseline.json')
    expect(jobs['bundle-size']).toContain('bundle-size-current.json')
    expect(statusComment).toContain('actions/download-artifact@')
    expect(statusComment).toContain('node scripts/bundle-size-comment.mjs')
    expect(statusComment).toContain('bundleSizeReport')
  })
})
