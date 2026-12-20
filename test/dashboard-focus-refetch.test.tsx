// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { focusManager, QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createQueryClient } from '@/components/providers'
import { useDAOStats, useVotingWeight } from '@/hooks/dao/reads'
import { useStatsHistory } from '@/hooks/dao/proposal-reads'
import { queryKeys } from '@/lib/query-keys'
import { QUERY_STALE_TIME_MS, SLOW_QUERY_STALE_TIME_MS } from '@/constants'

// #775: alt-tabbing back to the dashboard must not refetch the expensive,
// slow-changing stats, and a background refresh must not drop the page back to
// a loading state.

const mockGetTotalMembers = vi.fn()
const mockGetStatsHistory = vi.fn()
const mockGetVotingWeight = vi.fn()

vi.mock('@/lib/wallet', () => ({
  useWallet: () => ({ address: 'GALICE', isConnected: true, isRestoring: false }),
}))

vi.mock('@/lib/stellar', () => ({
  isContractConfigured: () => true,
  CONTRACT_ID: 'CTEST',
  NETWORK_PASSPHRASE: 'Test SDF Network ; September 2015',
}))

vi.mock('@/lib/backend-config', () => ({
  isBackendConfigured: () => true,
  BACKEND_URL: 'http://backend.test',
}))

vi.mock('@/lib/dao-client', () => ({
  daoRead: {
    getTotalMembers: (...a: unknown[]) => mockGetTotalMembers(...a),
    getActiveMembers: () => Promise.resolve(8),
    getConsensusThreshold: () => Promise.resolve(5100),
    getTreasuryBalance: () => Promise.resolve(BigInt(1_000_000)),
    getLoanPolicy: () => Promise.resolve({}),
    isPaused: () => Promise.resolve(false),
    getVotingWeight: (...a: unknown[]) => mockGetVotingWeight(...a),
  },
  daoWrite: () => ({}),
}))

vi.mock('@/lib/backend', () => ({
  backend: {
    getStats: vi.fn().mockResolvedValue({ totalLoans: 0 }),
    getEvents: vi.fn().mockResolvedValue([]),
    getStatsHistory: (...a: unknown[]) => mockGetStatsHistory(...a),
  },
}))

const day = (date: string) => ({
  date,
  principalLent: '100',
  principalRepaid: '50',
  defaults: 0,
  valueDefaulted: '0',
  cumulativeDefaultRatePercent: 0,
})

let client: QueryClient

function renderDashboardQueries() {
  return renderHook(
    () => ({
      stats: useDAOStats(),
      history: useStatsHistory(),
      // A cheap per-member read on the same page that keeps the default policy:
      // the control that proves the simulated focus does trigger refetches.
      weight: useVotingWeight('GALICE'),
    }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }
  )
}

/** Leave the tab and come back, as alt-tabbing does. */
async function refocusWindow() {
  await act(async () => {
    focusManager.setFocused(false)
    focusManager.setFocused(true)
  })
}

/** Move the clock forward without firing the 60 s polling timers. */
function advanceClock(ms: number) {
  vi.setSystemTime(Date.now() + ms)
}

describe('dashboard stats on window focus (#775)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    client = createQueryClient()
    mockGetTotalMembers.mockResolvedValue(10)
    mockGetStatsHistory.mockResolvedValue({ data: [day('2026-12-01')] })
    mockGetVotingWeight.mockResolvedValue(3)
  })

  afterEach(() => {
    cleanup()
    client.clear()
    focusManager.setFocused(undefined)
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  async function renderLoaded() {
    const view = renderDashboardQueries()
    await waitFor(() => {
      expect(view.result.current.stats.totalMembers).toBe(10)
      expect(view.result.current.history.history).toHaveLength(1)
      expect(view.result.current.weight.votingWeight).toBe(3)
    })
    expect(mockGetTotalMembers).toHaveBeenCalledTimes(1)
    expect(mockGetStatsHistory).toHaveBeenCalledTimes(1)
    expect(mockGetVotingWeight).toHaveBeenCalledTimes(1)
    return view
  }

  it('does not refetch the slow stats when the window regains focus after the default stale time', async () => {
    await renderLoaded()

    advanceClock(QUERY_STALE_TIME_MS + 1_000)
    await refocusWindow()

    // The cheap read is stale and refetches on focus, as before...
    await waitFor(() => expect(mockGetVotingWeight).toHaveBeenCalledTimes(2))
    // ...but the six-call contract stats read and the daily history do not.
    expect(mockGetTotalMembers).toHaveBeenCalledTimes(1)
    expect(mockGetStatsHistory).toHaveBeenCalledTimes(1)
  })

  it('refreshes the contract stats on focus only once they are older than the slow stale time, and never the daily history', async () => {
    await renderLoaded()

    advanceClock(SLOW_QUERY_STALE_TIME_MS + 1_000)
    await refocusWindow()

    await waitFor(() => expect(mockGetTotalMembers).toHaveBeenCalledTimes(2))
    expect(mockGetStatsHistory).toHaveBeenCalledTimes(1)
  })

  it('still refetches the slow stats at once when a write invalidates them, without a loading state', async () => {
    const { result } = await renderLoaded()

    let finishStats: (value: number) => void = () => {}
    mockGetTotalMembers.mockReturnValueOnce(
      new Promise<number>((resolve) => {
        finishStats = resolve
      })
    )
    let finishHistory: (value: unknown) => void = () => {}
    mockGetStatsHistory.mockReturnValueOnce(
      new Promise((resolve) => {
        finishHistory = resolve
      })
    )

    // What useWriteAction does after a confirmed transaction.
    await act(async () => {
      void client.invalidateQueries({ queryKey: queryKeys.daoStats() })
      void client.invalidateQueries({ queryKey: queryKeys.statsHistory() })
    })

    expect(mockGetTotalMembers).toHaveBeenCalledTimes(2)
    expect(mockGetStatsHistory).toHaveBeenCalledTimes(2)
    // While the refetch is in flight the loaded numbers stay on screen.
    expect(result.current.stats.isLoading).toBe(false)
    expect(result.current.stats.totalMembers).toBe(10)
    expect(result.current.history.isLoading).toBe(false)
    expect(result.current.history.history).toEqual([day('2026-12-01')])

    await act(async () => {
      finishStats(11)
      finishHistory({ data: [day('2026-12-01'), day('2026-12-02')] })
    })

    await waitFor(() => {
      expect(result.current.stats.totalMembers).toBe(11)
      expect(result.current.history.history).toHaveLength(2)
    })
  })
})
