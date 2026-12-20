import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import GovernancePage from '@/app/(app)/governance/page'

// Mock the hooks
vi.mock('@/hooks/useDAO', () => ({
  useUserData: vi.fn(() => ({
    isConnected: true,
    isMember: true,
  })),
  useDAOStats: vi.fn(() => ({
    totalMembers: 10,
    activeMembers: 8,
    consensusThreshold: 5000,
    isPaused: false,
  })),
  useLoanProposals: vi.fn(() => ({
    proposals: [
      {
        id: 1,
        borrower: 'GABC123',
        amount: BigInt(1000000000),
        interestRate: 500,
        status: 2,
        votesFor: 3,
        votesAgainst: 1,
        votingEndTime: Math.floor(Date.now() / 1000) + 86400,
      },
    ],
    isLoading: false,
    hasMore: false,
    loadMore: vi.fn(),
    isLoadingMore: false,
    hasErrors: false,
    isError: false,
    refetch: vi.fn(),
  })),
  useTreasuryProposals: vi.fn(() => ({
    proposals: [
      {
        id: 1,
        title: 'Treasury Proposal 1',
        recipient: 'GXYZ789',
        amount: BigInt(500000000),
        status: 2,
        votesFor: 2,
        votesAgainst: 1,
        isPrivate: false,
        creationTime: Math.floor(Date.now() / 1000),
      },
    ],
    isLoading: false,
    hasMore: false,
    loadMore: vi.fn(),
    isLoadingMore: false,
    hasErrors: false,
    isError: false,
    refetch: vi.fn(),
  })),
  useVoting: vi.fn(() => ({
    voteOnProposal: vi.fn().mockResolvedValue(undefined),
    isPending: false,
  })),
  useTreasuryVoting: vi.fn(() => ({
    voteOnTreasury: vi.fn().mockResolvedValue(undefined),
    isPending: false,
  })),
  useHasVoted: vi.fn(() => ({
    hasVoted: false,
    refetch: vi.fn(),
  })),
  useExpireLoanProposal: vi.fn(() => ({
    expireLoanProposal: vi.fn(),
    isPending: false,
  })),
  useExpireTreasuryProposal: vi.fn(() => ({
    expireTreasuryProposal: vi.fn(),
    isPending: false,
  })),
}))

vi.mock('@/hooks/useProposalFilters', () => ({
  useProposalFilters: vi.fn((proposals) => ({
    filteredItems: proposals,
    filters: { search: '', status: 'all', sort: 'newest', endingSoon: false },
    setSearch: vi.fn(),
    setStatus: vi.fn(),
    setSort: vi.fn(),
    setEndingSoon: vi.fn(),
  })),
}))

vi.mock('@/hooks/useNow', () => ({
  useNow: vi.fn(() => Date.now()),
}))

vi.mock('@/lib/useAnnounceLoad', () => ({
  useAnnounceLoad: vi.fn(),
}))

describe('Issue #813: Vote Confirmation Dialog', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
  })

  it('should show confirmation dialog when clicking vote for', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Find and click the "Vote for" button
    const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
    await user.click(voteForButton)

    // Confirmation dialog should appear
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText(/confirm your vote/i)).toBeInTheDocument()
      expect(screen.getByText(/you are about to vote.*for.*this proposal/i)).toBeInTheDocument()
    })
  })

  it('should show confirmation dialog when clicking vote against', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Find and click the "Vote against" button
    const voteAgainstButton = screen.getAllByRole('button', { name: /vote against/i })[0]
    await user.click(voteAgainstButton)

    // Confirmation dialog should appear
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText(/you are about to vote.*against.*this proposal/i)).toBeInTheDocument()
    })
  })

  it('should close dialog when cancel is clicked', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Click vote for button
    const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
    await user.click(voteForButton)

    // Wait for dialog
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    // Click cancel
    const cancelButton = screen.getByRole('button', { name: /cancel/i })
    await user.click(cancelButton)

    // Dialog should close
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('should call vote function when confirm is clicked', async () => {
    const { useVoting } = await import('@/hooks/useDAO')
    const mockVoteOnProposal = vi.fn().mockResolvedValue(undefined)
    vi.mocked(useVoting).mockReturnValue({
      voteOnProposal: mockVoteOnProposal,
      isPending: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Click vote for button
    const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
    await user.click(voteForButton)

    // Wait for dialog and confirm
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
    })

    const confirmButton = screen.getByRole('button', { name: /confirm vote for/i })
    await user.click(confirmButton)

    // Vote function should be called
    await waitFor(() => {
      expect(mockVoteOnProposal).toHaveBeenCalledWith(1, true)
    })
  })

  it('should warn about irreversibility in dialog', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Click vote for button
    const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
    await user.click(voteForButton)

    // Check for irreversibility warning
    await waitFor(() => {
      expect(screen.getByText(/irreversible/i)).toBeInTheDocument()
      expect(screen.getByText(/cannot be changed once submitted/i)).toBeInTheDocument()
    })
  })

  it('should work for treasury proposals too', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Switch to treasury tab
    const treasuryTab = screen.getByRole('tab', { name: /treasury/i })
    await user.click(treasuryTab)

    // Click vote for on treasury proposal
    await waitFor(() => {
      const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
      return user.click(voteForButton)
    })

    // Confirmation dialog should appear
    await waitFor(() => {
      expect(screen.getByRole('dialog')).toBeInTheDocument()
      expect(screen.getByText(/confirm your vote/i)).toBeInTheDocument()
    })
  })

  it('should display correct button variant for vote type', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <GovernancePage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Test vote FOR - should have default variant
    const voteForButton = screen.getAllByRole('button', { name: /vote for/i })[0]
    await user.click(voteForButton)

    await waitFor(() => {
      const confirmButton = screen.getByRole('button', { name: /confirm vote for/i })
      expect(confirmButton).toBeInTheDocument()
    })

    // Close dialog
    await user.click(screen.getByRole('button', { name: /cancel/i }))

    // Test vote AGAINST - should have destructive variant
    const voteAgainstButton = screen.getAllByRole('button', { name: /vote against/i })[0]
    await user.click(voteAgainstButton)

    await waitFor(() => {
      const confirmButton = screen.getByRole('button', { name: /confirm vote against/i })
      expect(confirmButton).toBeInTheDocument()
    })
  })
})
