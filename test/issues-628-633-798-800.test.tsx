// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { ServiceWorkerRegistration } from '@/components/ServiceWorkerRegistration'
import { buildMembersCsv } from '@/lib/members-csv'
import fs from 'node:fs'
import path from 'node:path'

vi.mock('@/lib/build-info', () => ({
  buildId: () => 'test-build-123',
}))

vi.mock('@/lib/stellar', () => ({
  formatStellarAddress: (addr: string) => `${addr.slice(0, 4)}…${addr.slice(-4)}`,
}))

vi.mock('@/lib/utils', () => ({
  formatToken: (v: string | number | bigint) => `${v} XLM`,
}))

describe('ourdao-frontend issues #628, #633, #798, #800', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('#628: daoWrite exposes setPauser and revokePauser wrappers', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/dao-client.ts'), 'utf8')
    expect(src).toContain("setPauser: (pauser: string) => send('set_pauser'")
    expect(src).toContain("revokePauser: () => send('revoke_pauser'")
  })

  it('#633: AppShell renders LiveConnectionStatus with polite aria-live and all 3 state labels', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AppShell.tsx'), 'utf8')
    expect(src).toContain("connected: 'Live'")
    expect(src).toContain("reconnecting: 'Reconnecting'")
    expect(src).toContain("offline: 'Offline'")
    expect(src).toContain('aria-live="polite"')
    expect(src).toContain('<LiveConnectionStatus />')
  })

  it('#798: ServiceWorkerRegistration catches registration failures without unhandled rejections', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {})
    const registerMock = vi.fn().mockRejectedValue(new Error('SW disabled by policy'))
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register: registerMock },
    })

    render(<ServiceWorkerRegistration />)

    await waitFor(() => {
      expect(registerMock).toHaveBeenCalledWith('/sw.js?v=test-build-123')
      expect(logSpy).toHaveBeenCalledWith('SW registration failed:', expect.any(Error))
    })
  })

  it('#800: buildMembersCsv formats visible columns and escapes commas/quotes', () => {
    const csv = buildMembersCsv([
      {
        address: 'GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF',
        name: 'Alice, "DAO"',
        has_active_loan: true,
        joined_ledger: 12345,
        stake: '500',
      },
      {
        address: 'GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB222',
        has_active_loan: false,
        joined_ledger: null,
        stake: '0',
      },
    ])

    const lines = csv.split('\n')
    expect(lines[0]).toBe('Name,Address,Status,Joined Ledger,Staked')
    expect(lines[1]).toBe(
      '"Alice, ""DAO""",GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF,Active loan,#12345,500 XLM'
    )
    expect(lines[2]).toBe(
      'GBBB…B222,GBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB222,Active,—,0 XLM'
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('#800: members page renders Export CSV button gated by isAdmin', () => {
    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/(app)/members/page.tsx'),
      'utf8'
    )
    expect(src).toContain('isAdmin && members.length > 0')
    expect(src).toContain('Export CSV')
    expect(src).toContain('downloadMembersCsv(members)')
  })
})
