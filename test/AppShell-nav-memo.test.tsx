// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import type { UserData } from '@/types/dao'

let currentPathname = '/dashboard'
const iconRenderCounts: Record<string, number> = {}

function makeTrackedIcon(name: string) {
  return function TrackedIcon(props: { className?: string }) {
    iconRenderCounts[name] = (iconRenderCounts[name] ?? 0) + 1
    return <svg data-testid={`icon-${name}`} className={props.className} />
  }
}

vi.mock('lucide-react', () => ({
  Home: makeTrackedIcon('Dashboard'),
  Banknote: makeTrackedIcon('Loans'),
  Users: makeTrackedIcon('Governance'),
  UsersRound: makeTrackedIcon('Members'),
  Landmark: makeTrackedIcon('Treasury'),
  ShieldCheck: makeTrackedIcon('Privacy'),
  Settings: makeTrackedIcon('Admin'),
  Menu: makeTrackedIcon('Menu'),
  TriangleAlert: makeTrackedIcon('TriangleAlert'),
  LogOut: makeTrackedIcon('Exit'),
  X: makeTrackedIcon('X'),
}))

vi.mock('next/navigation', () => ({
  usePathname: () => currentPathname,
}))

vi.mock('@/hooks/useDAO', () => ({
  useUserData: (): Partial<UserData> => ({ isAdmin: false }),
  useDAOStats: () => ({ indexerStale: false, isPaused: false, indexerError: false }),
  useContractVersion: () => ({ version: null, isLoading: false }),
}))

vi.mock('@/hooks/useLiveEvents', () => ({
  useStreamStatus: () => 'connected',
}))

vi.mock('@/lib/stellar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/stellar')>()
  return {
    ...actual,
    isContractConfigured: () => true,
    contractIdStatus: () => 'valid' as const,
  }
})

vi.mock('@/components/ConnectButton', () => ({
  ConnectButton: () => <button type="button">Connect Wallet</button>,
}))

vi.mock('@/components/NetworkBadge', () => ({
  NetworkBadge: () => null,
}))

vi.mock('@/components/NotificationCenter', () => ({
  default: () => <div data-testid="notification-center-stub" />,
}))

vi.mock('@/components/ThemeToggle', () => ({
  ThemeToggle: () => <button type="button" aria-label="Toggle theme" />,
}))

describe('AppShell nav memoization (#822)', () => {
  beforeEach(() => {
    currentPathname = '/dashboard'
    for (const key of Object.keys(iconRenderCounts)) {
      delete iconRenderCounts[key]
    }
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('re-renders only the previously-active and newly-active nav items on route change', async () => {
    const { AppShell } = await import('@/components/AppShell')
    const { rerender } = render(
      <AppShell>
        <h1>Dashboard</h1>
      </AppShell>
    )

    // Initial render: each of the 7 desktop nav items renders once.
    const navNames = ['Dashboard', 'Loans', 'Governance', 'Members', 'Treasury', 'Privacy', 'Exit']
    for (const name of navNames) {
      expect(iconRenderCounts[name]).toBe(1)
    }

    const dashboardLink = screen.getByRole('link', { name: 'Dashboard' })
    const loansLink = screen.getByRole('link', { name: 'Loans' })
    expect(dashboardLink).toHaveAttribute('aria-current', 'page')
    expect(loansLink).not.toHaveAttribute('aria-current')

    // Route change: /dashboard -> /loans
    currentPathname = '/loans'
    rerender(
      <AppShell>
        <h1>Loans</h1>
      </AppShell>
    )

    // Only Dashboard (previously active) and Loans (newly active) should have re-rendered.
    expect(iconRenderCounts['Dashboard']).toBe(2)
    expect(iconRenderCounts['Loans']).toBe(2)
    for (const unaffected of ['Governance', 'Members', 'Treasury', 'Privacy', 'Exit']) {
      expect(iconRenderCounts[unaffected]).toBe(1)
    }

    // Active-state styling and aria-current are updated properly in light & dark classes.
    expect(dashboardLink).not.toHaveAttribute('aria-current')
    expect(loansLink).toHaveAttribute('aria-current', 'page')
    expect(loansLink.className).toContain('bg-primary-50')
    expect(loansLink.className).toContain('dark:bg-primary-950/50')
  })

  it('does not re-render any nav item when navigating within the same active section', async () => {
    const { AppShell } = await import('@/components/AppShell')
    currentPathname = '/loans'
    const { rerender } = render(
      <AppShell>
        <h1>Loans</h1>
      </AppShell>
    )

    // Navigate to a nested route under /loans: active state for every item stays identical.
    currentPathname = '/loans/42'
    rerender(
      <AppShell>
        <h1>Loan 42</h1>
      </AppShell>
    )

    for (const name of [
      'Dashboard',
      'Loans',
      'Governance',
      'Members',
      'Treasury',
      'Privacy',
      'Exit',
    ]) {
      expect(iconRenderCounts[name]).toBe(1)
    }
    expect(screen.getByRole('link', { name: 'Loans' })).toHaveAttribute('aria-current', 'page')
  })
})
