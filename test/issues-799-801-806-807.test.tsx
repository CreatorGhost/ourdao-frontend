// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { ProposalText } from '@/components/ProposalText'
import fs from 'node:fs'
import path from 'node:path'

describe('ourdao-frontend issues #799, #801, #806, #807', () => {
  it('#799: CHANGELOG.md exists and follows Keep a Changelog with an Unreleased section', () => {
    const changelogPath = path.resolve(process.cwd(), 'CHANGELOG.md')
    expect(fs.existsSync(changelogPath)).toBe(true)
    const content = fs.readFileSync(changelogPath, 'utf8')
    expect(content).toContain('# Changelog')
    expect(content).toContain('## [Unreleased]')
    expect(content).toContain('Keep a Changelog')
  })

  it('#801: ProposalText renders inline markdown formatting cleanly without raw asterisks or HTML injection', () => {
    const { container } = render(
      <p data-testid="proposal-desc">
        <ProposalText text="## Fund **audit** and _security_ `review` <script>alert(1)</script>" />
      </p>
    )

    const p = screen.getByTestId('proposal-desc')
    expect(p.textContent).toBe('Fund audit and security review <script>alert(1)</script>')
    expect(container.querySelector('strong')?.textContent).toBe('audit')
    expect(container.querySelector('em')?.textContent).toBe('security')
    expect(container.querySelector('code')?.textContent).toBe('review')
    expect(container.querySelector('script')).toBeNull()
  })

  it('#806: ci-status-comment.yml distinguishes flaky reruns (run_attempt > 1) from first-attempt runs', () => {
    const wfPath = path.resolve(process.cwd(), '.github/workflows/ci-status-comment.yml')
    const content = fs.readFileSync(wfPath, 'utf8')
    expect(content).toContain('run.run_attempt')
    expect(content).toContain('runAttempt > 1')
    expect(content).toContain('prior failed attempt')
    expect(content).toContain('All checks passed.')
  })

  it('#807: gen-backend-types.sh checks for missing dao-bindings.ts prerequisite', () => {
    const scriptPath = path.resolve(process.cwd(), 'scripts/gen-backend-types.sh')
    const content = fs.readFileSync(scriptPath, 'utf8')
    expect(content).toContain('src/lib/generated/dao-bindings.ts')
    expect(content).toContain('npm run gen:contract')
  })
})
