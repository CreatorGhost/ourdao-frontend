import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import MembersPage from '@/app/(app)/members/page'
import type { BackendMember } from '@/lib/backend'

// Mock the hooks
vi.mock('@/hooks/useDAO', () => ({
  useMembers: vi.fn(() => ({
    members: [
      {
        address: 'GABC123XYZ456',
        name: 'Alice Smith',
        stake: BigInt(1000000000),
        joined_ledger: 12345,
        has_active_loan: false,
      },
      {
        address: 'GDEF789UVW012',
        name: 'Bob Johnson',
        stake: BigInt(2000000000),
        joined_ledger: 12346,
        has_active_loan: true,
      },
      {
        address: 'GHIJ345MNO678',
        name: null,
        stake: BigInt(500000000),
        joined_ledger: 12347,
        has_active_loan: false,
      },
    ] as BackendMember[],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  })),
}))

vi.mock('@/lib/useAnnounceLoad', () => ({
  useAnnounceLoad: vi.fn(),
}))

describe('Issue #815: Members Search Functionality', () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })

  it('should render search input when members are loaded', () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    expect(screen.getByPlaceholderText(/search by address or display name/i)).toBeInTheDocument()
  })

  it('should filter members by address', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Search by partial address
    await user.type(searchInput, 'GABC')

    // Should show Alice, hide others
    expect(screen.getByText('Alice Smith')).toBeInTheDocument()
    expect(screen.queryByText('Bob Johnson')).not.toBeInTheDocument()
  })

  it('should filter members by display name', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Search by name
    await user.type(searchInput, 'Bob')

    // Should show Bob, hide others
    expect(screen.getByText('Bob Johnson')).toBeInTheDocument()
    expect(screen.queryByText('Alice Smith')).not.toBeInTheDocument()
  })

  it('should be case-insensitive', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Search with lowercase
    await user.type(searchInput, 'alice')

    expect(screen.getByText('Alice Smith')).toBeInTheDocument()
  })

  it('should show "No members found" message when no matches', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Search for non-existent member
    await user.type(searchInput, 'nonexistent')

    expect(screen.getByText(/no members found/i)).toBeInTheDocument()
    expect(screen.getByText(/no members match "nonexistent"/i)).toBeInTheDocument()
  })

  it('should clear search when clear button is clicked', async () => {
    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Type a search query
    await user.type(searchInput, 'Alice')
    expect(searchInput).toHaveValue('Alice')

    // Click clear button
    const clearButton = screen.getByRole('button', { name: /clear search/i })
    await user.click(clearButton)

    // Search should be cleared
    expect(searchInput).toHaveValue('')
    
    // All members should be visible again
    expect(screen.getByText('Alice Smith')).toBeInTheDocument()
    expect(screen.getByText('Bob Johnson')).toBeInTheDocument()
  })

  it('should not show search input when loading', async () => {
    const { useMembers } = await import('@/hooks/useDAO')
    vi.mocked(useMembers).mockReturnValue({
      members: [],
      isLoading: true,
      isError: false,
      refetch: vi.fn(),
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    expect(screen.queryByPlaceholderText(/search by address or display name/i)).not.toBeInTheDocument()
  })

  it('should not show "Show more members" button when searching', async () => {
    // Mock more than 50 members to trigger pagination
    const { useMembers } = await import('@/hooks/useDAO')
    const manyMembers = Array.from({ length: 60 }, (_, i) => ({
      address: `GADDR${i}`,
      name: `Member ${i}`,
      stake: BigInt(1000000000),
      joined_ledger: 12345 + i,
      has_active_loan: false,
    })) as BackendMember[]

    vi.mocked(useMembers).mockReturnValue({
      members: manyMembers,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })

    render(
      <QueryClientProvider client={queryClient}>
        <MembersPage />
      </QueryClientProvider>
    )

    // Should show "Show more" button initially
    expect(screen.getByRole('button', { name: /show more members/i })).toBeInTheDocument()

    const user = userEvent.setup()
    const searchInput = screen.getByPlaceholderText(/search by address or display name/i)

    // Start searching
    await user.type(searchInput, 'Member')

    // "Show more" button should be hidden during search
    expect(screen.queryByRole('button', { name: /show more members/i })).not.toBeInTheDocument()
  })
})
