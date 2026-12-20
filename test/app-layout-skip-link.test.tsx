// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import type { ReactNode } from 'react'
import { Providers } from '@/components/providers'
import AppGroupLayout from '@/app/(app)/layout'
import { MAIN_CONTENT_ID } from '@/lib/a11y'

// #769: every (app) route — dashboard, loans, governance, treasury, members,
// admin, exit, privacy — must offer the skip link as its first tab stop, and
// activating it must land focus in the page content, past the header and nav.
// test/skip-link-and-focus.test.tsx composes <SkipLink> next to <AppShell> by
// hand; this renders the real tree a member gets: root Providers wrapping the
// (app) route group's layout.

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))

vi.mock('@/lib/wallet', () => {
  const wallet = {
    address: null,
    isConnected: false,
    connecting: false,
    connect: vi.fn(),
    disconnect: vi.fn(),
    signXDR: vi.fn(),
    networkMismatch: false,
    walletNetwork: null,
  }
  return {
    WalletProvider: ({ children }: { children: ReactNode }) => children,
    useWallet: () => wallet,
    useOptionalWallet: () => wallet,
  }
})

vi.mock('@/lib/stellar', async () => {
  const actual = await vi.importActual<typeof import('@/lib/stellar')>('@/lib/stellar')
  return { ...actual, isContractConfigured: () => true }
})

vi.mock('@/lib/dao-client', () => ({
  daoRead: {},
  daoWrite: () => ({}),
}))

vi.mock('@/lib/backend', () => ({
  isBackendConfigured: () => false,
  backend: {
    getLoans: vi.fn().mockResolvedValue([]),
    getNotifications: vi.fn().mockResolvedValue([]),
    getEvents: vi.fn().mockResolvedValue([]),
    getStats: vi.fn().mockResolvedValue(null),
    getAdminLog: vi.fn().mockResolvedValue([]),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
  },
}))

function DashboardStub() {
  return (
    <div>
      <h1>Dashboard</h1>
      <button type="button">Page action</button>
    </div>
  )
}

function renderAppRoute() {
  return render(
    <Providers>
      <AppGroupLayout>
        <DashboardStub />
      </AppGroupLayout>
    </Providers>
  )
}

describe('(app) layout skip link (#769)', () => {
  it('is the first tab stop', async () => {
    renderAppRoute()
    await userEvent.tab()
    expect(screen.getByRole('link', { name: 'Skip to main content' })).toHaveFocus()
  })

  it('moves focus to the main content region, skipping the header and nav', async () => {
    renderAppRoute()
    const main = screen.getByRole('main')
    expect(main).toHaveAttribute('id', MAIN_CONTENT_ID)
    expect(main).toHaveAttribute('tabindex', '-1')

    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    expect(main).toHaveFocus()

    await userEvent.tab()
    expect(screen.getByRole('button', { name: 'Page action' })).toHaveFocus()
  })

  it('is styled with theme tokens that are defined for both light and dark mode', () => {
    renderAppRoute()
    const link = screen.getByRole('link', { name: 'Skip to main content' })
    expect(link.className).toContain('focus:bg-primary')
    expect(link.className).toContain('focus:text-primary-foreground')

    const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8')
    const dark = css.slice(css.indexOf('.dark {'))
    for (const token of ['--color-primary:', '--color-primary-foreground:']) {
      expect(css.indexOf(token)).toBeGreaterThan(-1)
      expect(dark).toContain(token)
    }
  })
})

describe('(app) routes keep a single skip-link target (#769)', () => {
  const appDir = join(process.cwd(), 'src/app/(app)')

  function routeFiles(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) return routeFiles(path)
      return /\.(tsx|ts)$/.test(name) && !name.endsWith('.test.tsx') ? [path] : []
    })
  }

  // AppShell owns the one <main id="main-content">. A route that rendered its
  // own <main> or reused the id would give the skip link an ambiguous target.
  it.each(routeFiles(appDir).map((file) => [relative(appDir, file), file]))(
    '%s renders no second <main> landmark or main-content id',
    (_name, file) => {
      // Comments may mention <main> (e.g. "renders inside AppShell's <main>").
      const source = readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '')
      expect(source).not.toMatch(/<main[\s>]/)
      expect(source).not.toMatch(/MAIN_CONTENT_ID|['"]main-content['"]/)
    }
  )
})
