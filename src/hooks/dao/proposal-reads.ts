'use client'

import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useWallet } from '@/lib/wallet'
import { isContractConfigured } from '@/lib/stellar'
import { daoRead } from '@/lib/dao-client'
import { backend } from '@/lib/backend'
import { isBackendConfigured } from '@/lib/backend-config'
import {
  asBigInt,
  mapLoanProposal,
  mapLoan,
  mapTreasuryProposal,
  toAdminLogEntry,
  type UILoan,
} from '@/lib/dao-mappers'
import { fetchProposalPage } from './enumeration'
import { queryKeys } from '@/lib/query-keys'
import { QUERY_REFRESH_INTERVAL_MS, SLOW_QUERY_STALE_TIME_MS } from '@/constants'
import { useStreamPolling } from '@/hooks/useLiveEvents'

/** All loan proposals (newest first), read live from the contract, paginated. */
export function useLoanProposals() {
  const backendConfigured = isBackendConfigured()
  const refetchInterval = useStreamPolling(backendConfigured)
  const {
    data: stats,
    isError: countError,
    refetch: refetchCount,
  } = useQuery({
    queryKey: queryKeys.backendStats(),
    enabled: backendConfigured,
    queryFn: ({ signal }) => backend.getStats({ signal }),
    refetchInterval,
    refetchIntervalInBackground: false,
  })
  const count = stats?.totalLoanProposals ?? 0

  const {
    data,
    isLoading,
    isError: listError,
    refetch: refetchList,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: queryKeys.loanProposals(count),
    // A repayment (or any write on the detail page) must never be followed by
    // a stale list: refetch unconditionally when the member navigates back to
    // /loans, even if the invalidation raced the navigation (#745).
    refetchOnMount: 'always',
    // The page's primary data: a failed read goes to the error boundary.
    meta: { boundary: true },
    enabled: isContractConfigured() && count > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchProposalPage(count, pageParam, (id) => daoRead.getLoanProposal(id), mapLoanProposal),
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  })

  // Memoize so the array keeps a stable identity across renders; consumers use
  // it as an effect/memo dependency and a fresh array each render would loop.
  const proposals = useMemo(() => (data?.pages ?? []).flatMap((p) => p.items), [data])
  const hasErrors = useMemo(() => (data?.pages ?? []).some((p) => p.hasErrors), [data])

  return {
    proposals,
    isLoading,
    count,
    hasMore: !!hasNextPage,
    loadMore: fetchNextPage,
    isLoadingMore: isFetchingNextPage,
    hasErrors,
    /** The proposal count (indexer) or the list read failed, so an empty list is not real. */
    isError: countError || listError,
    refetch: () => {
      if (countError) void refetchCount()
      void refetchList()
    },
  }
}

/** Whether the connected wallet has already voted (loan) or at least
 *  committed (private treasury) on the given proposal — read directly from
 *  the contract's `has_voted` view, never inferred from indexer events. */
export function useHasVoted(kind: 'Loan' | 'Treasury', proposalId: number, enabled = true) {
  const { address } = useWallet()
  const { data, refetch } = useQuery({
    queryKey: address
      ? queryKeys.hasVoted(kind, proposalId, address)
      : queryKeys.hasVotedDisabled(kind, proposalId),
    enabled:
      enabled &&
      isContractConfigured() &&
      !!address &&
      Number.isFinite(proposalId) &&
      proposalId >= 0,
    queryFn: () => daoRead.hasVoted(kind, proposalId, address!),
    refetchOnMount: 'always',
  })
  return { hasVoted: !!data, refetch }
}

/** A single loan proposal by id, including the connected wallet's real
 *  hasVoted state. */
export function useLoanProposal(id: number) {
  const {
    data,
    isLoading,
    refetch: refetchProposal,
  } = useQuery({
    queryKey: queryKeys.loanProposal(id),
    // The subject of the loan detail page: a failed read must not fall
    // through to "proposal not found".
    meta: { boundary: true },
    enabled: isContractConfigured() && Number.isFinite(id) && id >= 0,
    queryFn: () => daoRead.getLoanProposal(id),
    refetchOnMount: 'always',
  })
  const { hasVoted, refetch: refetchHasVoted } = useHasVoted('Loan', id)

  const proposal = useMemo(() => (data ? mapLoanProposal(data, hasVoted) : null), [data, hasVoted])

  const refetch = useCallback(async () => {
    await Promise.all([refetchProposal(), refetchHasVoted()])
  }, [refetchProposal, refetchHasVoted])

  return { proposal, isLoading, refetch }
}

/** The disbursed Loan for a given id, once its proposal has been approved.
 *  `enabled` gates the fetch — pass whether the proposal is actually
 *  Approved, since get_loan on a still-pending or rejected proposal id has
 *  nothing to return. See src/lib/dao-mappers.ts for why a loan and its
 *  originating proposal share the same id. */
export function useLoan(id: number, enabled: boolean) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: queryKeys.loan(id),
    enabled: isContractConfigured() && enabled && Number.isFinite(id) && id >= 0,
    queryFn: async (): Promise<UILoan | null> => {
      const raw = await daoRead.getLoan(id)
      return raw ? mapLoan(raw) : null
    },
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return { loan: data ?? null, isLoading, refetch }
}

/** All treasury withdrawal proposals (newest first), read live from the contract, paginated. */
export function useTreasuryProposals() {
  const backendConfigured = isBackendConfigured()
  const refetchInterval = useStreamPolling(backendConfigured)
  const {
    data: stats,
    isError: countError,
    refetch: refetchCount,
  } = useQuery({
    queryKey: queryKeys.backendStats(),
    enabled: backendConfigured,
    queryFn: ({ signal }) => backend.getStats({ signal }),
    refetchInterval,
    refetchIntervalInBackground: false,
  })
  const count = stats?.totalTreasuryProposals ?? 0

  const {
    data,
    isLoading,
    isError: listError,
    refetch: refetchList,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: queryKeys.treasuryProposals(count),
    // The page's primary data: a failed read goes to the error boundary.
    meta: { boundary: true },
    enabled: isContractConfigured() && count > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam }) =>
      fetchProposalPage(
        count,
        pageParam,
        (id) => daoRead.getTreasuryProposal(id),
        mapTreasuryProposal
      ),
    getNextPageParam: (lastPage) => lastPage.nextOffset,
  })

  const proposals = useMemo(() => (data?.pages ?? []).flatMap((p) => p.items), [data])
  const hasErrors = useMemo(() => (data?.pages ?? []).some((p) => p.hasErrors), [data])

  return {
    proposals,
    isLoading,
    count,
    hasMore: !!hasNextPage,
    loadMore: fetchNextPage,
    isLoadingMore: isFetchingNextPage,
    hasErrors,
    isError: countError || listError,
    refetch: () => {
      if (countError) void refetchCount()
      void refetchList()
    },
  }
}

/** A single treasury proposal by id. */
export function useTreasuryProposal(id: number) {
  const {
    data,
    isLoading,
    isError,
    refetch: refetchProposal,
  } = useQuery({
    queryKey: queryKeys.treasuryProposal(id),
    meta: { boundary: true },
    enabled: isContractConfigured() && Number.isFinite(id) && id >= 0,
    queryFn: () => daoRead.getTreasuryProposal(id),
    refetchOnMount: 'always',
  })
  const { hasVoted, refetch: refetchHasVoted } = useHasVoted('Treasury', id)

  const proposal = useMemo(() => (data ? mapTreasuryProposal(data) : null), [data])

  const refetch = useCallback(async () => {
    await Promise.all([refetchProposal(), refetchHasVoted()])
  }, [refetchProposal, refetchHasVoted])

  return { proposal, isLoading, isError, hasVoted, refetch }
}

/**
 * The connected member's current stake (in token base units).
 *
 * `stake` is `null` until the read has succeeded. It is never coerced to `0`
 * while the read is in flight or after it fails: a zero would read as a real
 * balance and drive a wrong voting weight (#486).
 */
export function useStake(): {
  stake: bigint | null
  isLoading: boolean
  isError: boolean
  refetch: () => void
} {
  const { address } = useWallet()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: address ? queryKeys.stake(address) : queryKeys.stakeDisabled(),
    enabled: !!address && isContractConfigured(),
    queryFn: () => daoRead.getStake(address!),
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return {
    stake: data === undefined ? null : asBigInt(data),
    isLoading,
    isError,
    refetch: () => void refetch(),
  }
}

// ---------------------------------------------------------------------------
// Proposal documents (the Filecoin-analog content hash)
//
// The contract stores an opaque byte string per proposal; the convention here
// is that it's a UTF-8 content id (an IPFS CID or digest). We decode on read
// (encoding on write is the write hook's job).
// ---------------------------------------------------------------------------

export function useProposalDocument(kind: 'Loan' | 'Treasury', id: number) {
  const { data, isLoading, refetch } = useQuery({
    queryKey: queryKeys.proposalDocument(kind, id),
    enabled: isContractConfigured() && Number.isFinite(id) && id >= 0,
    queryFn: async () => {
      const bytes = await daoRead.getDocument(kind, id)
      return bytes && bytes.length ? new TextDecoder().decode(bytes) : null
    },
  })
  return { cid: data ?? null, isLoading, refetch }
}

/** The current admin set, read live from the contract. */
export function useAdmins() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.admins(),
    enabled: isContractConfigured(),
    queryFn: () => daoRead.getAdmins(),
  })
  return { admins: data ?? [], isLoading, isError, refetch }
}

/** The admin/governance event history (init, admin add/remove, threshold,
 *  policy, pause/unpause), indexed off-chain since the contract keeps no
 *  queryable log of its own admin actions. */
export function useAdminLog(limit = 50) {
  const backendConfigured = isBackendConfigured()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.adminLog(limit),
    enabled: backendConfigured,
    queryFn: ({ signal }) => backend.getAdminLog(limit, { signal }),
    refetchInterval: backendConfigured ? QUERY_REFRESH_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
  })
  const entries = useMemo(() => (data ?? []).map(toAdminLogEntry), [data])
  return { entries, isLoading, isError, refetch }
}

export function useFailedEvents() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.failedEvents(),
    queryFn: ({ signal }) => backend.getFailedEvents({ signal }),
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return {
    failedEvents: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

/** Whitelisted token addresses the DAO currently accepts (#623). */
export function useWhitelistedTokens() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.whitelistedTokens(),
    enabled: isContractConfigured(),
    queryFn: () => daoRead.getWhitelistedTokens(),
  })
  return {
    tokens: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

/** Admin audit log from the backend (#555). */
export function useAuditLog(limit = 100) {
  const backendConfigured = isBackendConfigured()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.auditLog(limit),
    enabled: backendConfigured,
    queryFn: ({ signal }) => backend.getAuditLog(limit, { signal }),
    refetchInterval: backendConfigured ? QUERY_REFRESH_INTERVAL_MS : false,
    refetchIntervalInBackground: false,
  })
  return {
    entries: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

/** Daily loan aggregates from the backend (#555). */
export function useStatsHistory() {
  const backendConfigured = isBackendConfigured()
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.statsHistory(),
    enabled: backendConfigured,
    queryFn: ({ signal }) => backend.getStatsHistory({ signal }),
    // Daily aggregates: they cannot change between two window focuses (#775).
    staleTime: SLOW_QUERY_STALE_TIME_MS,
    refetchOnWindowFocus: false,
  })
  return {
    history: data?.data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

/** Re-evaluate a single quarantined event (#555). Requires a signed
 *  StellarSignature header — the signer is the connected wallet. */
export function useReevaluateFailedEvent() {
  const { address, signMessage } = useWallet()
  const queryClient = useQueryClient()
  const [isPending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reevaluate = useCallback(
    async (id: number | string): Promise<boolean> => {
      if (!address || !signMessage) {
        setError('Connect your wallet first')
        return false
      }
      setPending(true)
      setError(null)
      try {
        const result = await serializePerAddress(address, () =>
          backend.reevaluateFailedEvent(id, { address, signMessage })
        )
        if (!result.ok) {
          setError(result.message)
          return false
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.failedEvents() })
        void queryClient.invalidateQueries({ queryKey: queryKeys.auditLog(100) })
        return true
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not re-evaluate event')
        return false
      } finally {
        setPending(false)
      }
    },
    [address, signMessage, queryClient]
  )

  return { reevaluate, isPending, error }
}

/** Batch-resolve all quarantined events (#555). Requires a signed
 *  StellarSignature header — the signer is the connected wallet. */
export function useBatchResolveFailedEvents() {
  const { address, signMessage } = useWallet()
  const queryClient = useQueryClient()
  const [isPending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const batchResolve = useCallback(async (): Promise<boolean> => {
    if (!address || !signMessage) {
      setError('Connect your wallet first')
      return false
    }
    setPending(true)
    setError(null)
    try {
      const result = await serializePerAddress(address, () =>
        backend.batchResolveFailedEvents({ address, signMessage })
      )
      if (!result.ok) {
        setError(result.message)
        return false
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.failedEvents() })
      void queryClient.invalidateQueries({ queryKey: queryKeys.auditLog(100) })
      return true
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not batch-resolve events')
      return false
    } finally {
      setPending(false)
    }
  }, [address, signMessage, queryClient])

  return { batchResolve, isPending, error }
}

export function useDocumentHistory(kind: 'loan' | 'treasury' | string, proposalId: number) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.documentHistory(kind, proposalId),
    queryFn: ({ signal }) => backend.getDocumentHistory(kind, proposalId, { signal }),
    enabled: proposalId > 0,
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return {
    history: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

export function useLoanTimeline(id: number) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.loanTimeline(id),
    queryFn: ({ signal }) => backend.getLoanTimeline(id, { signal }),
    enabled: id > 0,
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return {
    timeline: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

export function useTreasuryTimeline(id: number) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.treasuryTimeline(id),
    queryFn: ({ signal }) => backend.getTreasuryTimeline(id, { signal }),
    enabled: id > 0,
    refetchInterval: QUERY_REFRESH_INTERVAL_MS,
    refetchIntervalInBackground: false,
  })
  return {
    timeline: data ?? [],
    isLoading,
    isError,
    refetch,
  }
}

/** Full on-chain event trail for one proposal, in contract order (#722, #723). */
export function useProposalHistory(kind: 'Loan' | 'Treasury', id: number) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['proposalHistory', kind, id],
    queryFn: () => daoRead.getProposalHistory(kind, id),
    enabled: id > 0,
  })
  return { history: data ?? [], isLoading, isError, refetch }
}
