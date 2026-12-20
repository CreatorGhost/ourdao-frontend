// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '@testing-library/react'
import type { UserData } from '@/types/dao'
import RegisterPage from '@/app/register/page'

// #751: the member guard appends `next` when it bounces a non-member to
// /register; the register flow must return them there instead of always
// sending them to /dashboard.

const mockPush = vi.fn()
const mockReplace = vi.fn()

vi.mock('next/navigation', () => ({
  usePathname: () => '/register',
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
}))

let mockIsMember = false

vi.mock('@/hooks/useDAO', () => ({
  useDAOStats: () => ({
    activeMembers: 8,
    membershipFee: BigInt(100_0000000),
  }),
  useUserData: (): UserData => ({
    isConnected: true,
    address: 'GALICE',
    isLoading: false,
    isMember: mockIsMember,
    isAdmin: false,
    votingWeight: 1,
    pendingYield: BigInt(0),
    hasActiveLoan: false,
    loans: [],
    refetch: vi.fn(),
  }),
  useMemberRegistration: () => ({
    registerMember: vi.fn(),
    isPending: false,
    error: null,
    isSuccess: false,
    cancelSignature: vi.fn(),
  }),
  useToken: () => ({
    isError: false,
    balance: BigInt(1_000_0000000),
    format: (value: bigint) => String(value),
    symbol: 'OUSD',
  }),
}))

describe('register flow return destination (#751)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockIsMember = false
  })

  it('returns a just-registered member to the guarded route they came from', async () => {
    window.history.pushState({}, '', '/register?next=%2Floans%2Frequest')
    mockIsMember = true

    render(<RegisterPage />)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/loans/request'))
    expect(mockReplace).not.toHaveBeenCalledWith('/dashboard')
  })

  it('lands a direct registration on /dashboard when there is no next param', async () => {
    window.history.pushState({}, '', '/register')
    mockIsMember = true

    render(<RegisterPage />)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/dashboard'))
  })

  it('ignores a next param that is not a local path', async () => {
    window.history.pushState({}, '', '/register?next=https%3A%2F%2Fevil.example')
    mockIsMember = true

    render(<RegisterPage />)

    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/dashboard'))
    expect(mockReplace).not.toHaveBeenCalledWith('https://evil.example')
  })
})
