'use client'

import { useMemo, useCallback } from 'react'
import { useSearchParams, useRouter, usePathname } from 'next/navigation'

export type ProposalSortOrder = 'newest' | 'oldest' | 'amount_high' | 'amount_low'

/** "Ending soon" threshold: active proposals closing within this window (#739). */
const ENDING_SOON_THRESHOLD_SECONDS = 24 * 60 * 60

/** Status code for a proposal that is open for voting (loans and treasury alike). */
const ACTIVE_VOTING_STATUS = 2

export interface ProposalFilterState {
  search: string
  status: string
  sort: ProposalSortOrder
  endingSoon: boolean
}

export interface FilterableProposal {
  id: number
  status: number
  amount?: bigint
  borrower?: string
  recipient?: string
  purpose?: string
  title?: string
  description?: string
  /** Unix seconds when the voting window closes; absent when unknown (#739). */
  votingEndTime?: number
}

/**
 * Reusable hook for proposal filtering, text search, and sorting.
 * Query state is persisted to the URL search parameters so state survives reloads.
 */
export function useProposalFilters<T extends FilterableProposal>(
  items: T[],
  defaultStatus = 'all'
) {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()

  const status = searchParams.get('status') ?? defaultStatus
  const search = searchParams.get('search') ?? ''
  const sort = (searchParams.get('sort') as ProposalSortOrder) ?? 'newest'
  const endingSoon = searchParams.get('endingSoon') === '1'

  const updateFilters = useCallback(
    (updates: Partial<ProposalFilterState>) => {
      const params = new URLSearchParams(searchParams.toString())
      if (updates.status !== undefined) {
        if (updates.status === 'all') params.delete('status')
        else params.set('status', updates.status)
      }
      if (updates.search !== undefined) {
        if (!updates.search.trim()) params.delete('search')
        else params.set('search', updates.search.trim())
      }
      if (updates.sort !== undefined) {
        if (updates.sort === 'newest') params.delete('sort')
        else params.set('sort', updates.sort)
      }
      if (updates.endingSoon !== undefined) {
        if (updates.endingSoon) params.set('endingSoon', '1')
        else params.delete('endingSoon')
      }
      const qs = params.toString()
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    },
    [searchParams, router, pathname]
  )

  const filteredItems = useMemo(() => {
    let result = [...items]

    if (status !== 'all') {
      const statusNum = Number(status)
      if (!isNaN(statusNum)) {
        result = result.filter((item) => item.status === statusNum)
      }
    }

    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((item) => {
        const text =
          `${item.purpose ?? ''} ${item.title ?? ''} ${item.description ?? ''} ${item.borrower ?? ''} ${item.recipient ?? ''} #${item.id}`.toLowerCase()
        return text.includes(q)
      })
    }

    if (endingSoon) {
      // Only proposals still open for voting that close within the threshold.
      // Items with no known end time cannot be placed in the window, so they
      // are excluded rather than guessed at.
      const nowSec = Math.floor(Date.now() / 1000)
      result = result.filter((item) => {
        if (item.status !== ACTIVE_VOTING_STATUS) return false
        const end = item.votingEndTime ?? 0
        const remaining = end - nowSec
        return end > 0 && remaining > 0 && remaining <= ENDING_SOON_THRESHOLD_SECONDS
      })
      // Soonest closing first (#739).
      result.sort((a, b) => (a.votingEndTime ?? 0) - (b.votingEndTime ?? 0))
      return result
    }

    result.sort((a, b) => {
      if (sort === 'newest') return b.id - a.id
      if (sort === 'oldest') return a.id - b.id
      if (sort === 'amount_high') return Number((b.amount ?? BigInt(0)) - (a.amount ?? BigInt(0)))
      if (sort === 'amount_low') return Number((a.amount ?? BigInt(0)) - (b.amount ?? BigInt(0)))
      return 0
    })

    return result
  }, [items, status, search, sort, endingSoon])

  return {
    filters: { search, status, sort, endingSoon },
    setSearch: (s: string) => updateFilters({ search: s }),
    setStatus: (st: string) => updateFilters({ status: st }),
    setSort: (so: ProposalSortOrder) => updateFilters({ sort: so }),
    setEndingSoon: (on: boolean) => updateFilters({ endingSoon: on }),
    filteredItems,
  }
}
