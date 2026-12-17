// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import RequestLoanPage from '@/app/(app)/loans/request/page'

// Mock the hooks
vi.mock('@/hooks/useDAO', () => ({
  useDAOStats: vi.fn(() => ({
    initialized: true,
    treasuryBalance: BigInt(1000000000),
    maxLoanToTreasuryRatio: 5000,
    isPaused: false,
    features: { documentStorage: true },
  })),
  useUserData: vi.fn(() => ({
    isConnected: true,
    isMember: true,
    hasActiveLoan: false,
  })),
  useLoanRequest: vi.fn(() => ({
    requestLoan: vi.fn(),
    isPending: false,
  })),
  useAttachDocument: vi.fn(() => ({
    attach: vi.fn(),
    isPending: false,
  })),
  useLoanTerms: vi.fn((amount) => {
    if (!amount) return { terms: null, isLoading: false, isError: false }
    return {
      terms: {
        interestRate: 500,
        totalRepayment: amount + amount / BigInt(10),
        duration: 86400 * 30,
      },
      isLoading: false,
      isError: false,
    }
  }),
  useLoanEligibility: vi.fn(() => ({
    eligibility: { eligible: true },
    isLoading: false,
  })),
}))

vi.mock('@/hooks/useRequireMember', () => ({
  useRequireMember: vi.fn(() => ({
    isResolving: false,
  })),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
  }),
}))

describe('Issue #814 & #824: Loan Request Form Submit Button Double-Submit Guard', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    })
  })

  it('should disable submit button while a request is pending (double-submit guard)', async () => {
    const { useLoanRequest, useLoanTerms } = await import('@/hooks/useDAO')

    // Mock pending request
    vi.mocked(useLoanRequest).mockReturnValue({
      requestLoan: vi.fn(),
      isPending: true, // Submission in progress
    })

    // Mock terms loaded
    vi.mocked(useLoanTerms).mockReturnValue({
      terms: {
        interestRate: 500,
        totalRepayment: BigInt(1100000000),
        duration: 86400 * 30,
      },
      isLoading: false,
      isError: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <RequestLoanPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Fill form and navigate to review step
    const amountInput = screen.getByLabelText(/loan amount/i)
    await user.type(amountInput, '1000')

    // Navigate to final step
    await user.click(screen.getByRole('button', { name: /next/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))

    // Submit button should be disabled while request is pending
    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /submit|submitting/i })
      expect(submitButton).toBeDisabled()
    })
  })

  it('should disable submit button while document attachment is pending', async () => {
    const { useAttachDocument, useLoanTerms } = await import('@/hooks/useDAO')

    // Mock pending document attach
    vi.mocked(useAttachDocument).mockReturnValue({
      attach: vi.fn(),
      isPending: true, // Document attachment in progress
    })

    // Mock terms loaded
    vi.mocked(useLoanTerms).mockReturnValue({
      terms: {
        interestRate: 500,
        totalRepayment: BigInt(1100000000),
        duration: 86400 * 30,
      },
      isLoading: false,
      isError: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <RequestLoanPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    const amountInput = screen.getByLabelText(/loan amount/i)
    await user.type(amountInput, '1000')

    await user.click(screen.getByRole('button', { name: /next/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))

    // Submit button should be disabled while attach is pending
    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /submit|submitting/i })
      expect(submitButton).toBeDisabled()
    })
  })

  it('should disable submit button while terms are loading', async () => {
    const { useLoanTerms } = await import('@/hooks/useDAO')

    // Mock terms loading state
    vi.mocked(useLoanTerms).mockReturnValue({
      terms: null,
      isLoading: true,
      isError: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <RequestLoanPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Navigate to step 1 and fill amount
    const amountInput = screen.getByLabelText(/loan amount/i)
    await user.type(amountInput, '1000')

    // Navigate through steps
    const nextButton = screen.getByRole('button', { name: /next/i })
    await user.click(nextButton) // Step 2
    await user.click(screen.getByRole('button', { name: /next/i })) // Step 3

    // Submit button should be disabled while terms are loading
    const submitButton = screen.getByRole('button', { name: /submit request|calculating terms/i })
    expect(submitButton).toBeDisabled()
  })

  it('should enable submit button when terms finish loading', async () => {
    const { useLoanTerms } = await import('@/hooks/useDAO')

    // Mock terms loaded successfully
    vi.mocked(useLoanTerms).mockReturnValue({
      terms: {
        interestRate: 500,
        totalRepayment: BigInt(1100000000),
        duration: 86400 * 30,
      },
      isLoading: false,
      isError: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <RequestLoanPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    // Fill form and navigate to review step
    const amountInput = screen.getByLabelText(/loan amount/i)
    await user.type(amountInput, '1000')

    // Navigate to final step
    await user.click(screen.getByRole('button', { name: /next/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))

    // Submit button should be enabled
    await waitFor(() => {
      const submitButton = screen.getByRole('button', { name: /submit request/i })
      expect(submitButton).not.toBeDisabled()
    })
  })

  it('should show "Calculating terms..." text when terms are loading', async () => {
    const { useLoanTerms } = await import('@/hooks/useDAO')

    vi.mocked(useLoanTerms).mockReturnValue({
      terms: null,
      isLoading: true,
      isError: false,
    })

    render(
      <QueryClientProvider client={queryClient}>
        <RequestLoanPage />
      </QueryClientProvider>
    )

    const user = userEvent.setup()

    const amountInput = screen.getByLabelText(/loan amount/i)
    await user.type(amountInput, '1000')

    await user.click(screen.getByRole('button', { name: /next/i }))
    await user.click(screen.getByRole('button', { name: /next/i }))

    await waitFor(() => {
      expect(screen.getByText(/calculating terms/i)).toBeInTheDocument()
    })
  })
})
