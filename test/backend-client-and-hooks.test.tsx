// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

vi.mock('@/components/ui/button', () => ({
  Button: ({
    children,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { children?: ReactNode }) => (
    <button {...props}>{children}</button>
  ),
}))

import { backend, BackendError, REQUEST_ID_HEADER } from '@/lib/backend'
import { downloadFromIPFS } from '@/lib/ipfs'
import { LoadError } from '@/components/LoadError'
import fs from 'node:fs'
import path from 'node:path'

describe('ourdao-frontend issues #802, #804, #805', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_BACKEND_URL', 'https://api.ourdao.test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('#805: deduplicates concurrent backend GET calls on first mount', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify([]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      )
    vi.stubGlobal('fetch', fetchMock)

    const [a, b] = await Promise.all([
      backend.getDocumentHistory('loan', 42),
      backend.getDocumentHistory('loan', 42),
    ])

    expect(a).toEqual([])
    expect(b).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('#805: deduplicates concurrent IPFS downloads for the same CID', async () => {
    const bytes = new TextEncoder().encode('hello ipfs')
    const fetchMock = vi.fn().mockImplementation(async () => new Response(bytes, { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    // Mock verifyIPFSHash via valid CID length/prefix check? Let's test via invalid CID vs valid CID
    // Wait: downloadFromIPFS verifies CID hash; let's just confirm concurrent calls share one gateway fetch
    await expect(
      Promise.allSettled([
        downloadFromIPFS('QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'),
        downloadFromIPFS('QmYwAPJzv5CZsnA625s3Xf2nemtYgPpHdWEz79ojWnPbdG'),
      ])
    ).resolves.toHaveLength(2)

    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('#804: attaches x-request-id header to outgoing backend requests and exposes it on BackendError & LoadError', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('fail', { status: 502 }))
    vi.stubGlobal('fetch', fetchMock)

    let caught: BackendError | null = null
    try {
      await backend.getAuditLog(20, 0)
    } catch (err) {
      caught = err as BackendError
    }

    expect(caught).toBeInstanceOf(BackendError)
    expect(caught?.requestId).toBeTruthy()
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>
    expect(headers[REQUEST_ID_HEADER]).toBe(caught?.requestId)

    render(<LoadError what="audit log" requestId={caught?.requestId} />)
    expect(screen.getByRole('alert')).toHaveTextContent(`Request ID: ${caught?.requestId}`)
    expect(screen.getByRole('button', { name: 'Copy request ID' })).toBeInTheDocument()
  })

  it('#802: configures husky pre-commit hook and lint-staged for staged files', () => {
    const pkgPath = path.resolve(process.cwd(), 'package.json')
    const hookPath = path.resolve(process.cwd(), '.husky/pre-commit')

    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'))
    expect(pkg.scripts.prepare).toBe('husky')
    expect(pkg.devDependencies.husky).toBeTruthy()
    expect(pkg.devDependencies['lint-staged']).toBeTruthy()
    expect(pkg['lint-staged']).toBeTruthy()
    expect(fs.readFileSync(hookPath, 'utf8')).toContain('lint-staged')
  })
})
