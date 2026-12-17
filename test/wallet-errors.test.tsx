// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import toast from 'react-hot-toast'
import { classifyWalletKitError, mapWalletKitError } from '@/lib/wallet-errors'
import { ConnectButton } from '@/components/ConnectButton'

const mockConnect = vi.fn()
const mockConnectWithKit = vi.fn()
const mockDisconnect = vi.fn()
const mockRegisterMember = vi.fn()
const mockPush = vi.fn()
let mockRegistrationError: Error | null = null

vi.mock('react-hot-toast', () => ({
  default: { error: vi.fn(), success: vi.fn(), loading: vi.fn() },
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: vi.fn() }),
}))

let mockWalletConnected = false
let mockWalletAddress: string | null = null

vi.mock('@/lib/wallet', () => ({
  useWallet: () => ({
    address: mockWalletAddress,
    isConnected: mockWalletConnected,
    connecting: false,
    networkMismatch: false,
    connect: mockConnect,
    connectWithKit: mockConnectWithKit,
    disconnect: mockDisconnect,
  }),
}))

vi.mock('@/hooks/useDAO', () => ({
  useDAOStats: () => ({ activeMembers: 12, membershipFee: BigInt(100) }),
  useUserData: () => ({
    address: 'GALICE',
    isConnected: true,
    isMember: false,
    isLoading: false,
    isRestoring: false,
  }),
  useToken: () => ({
    balance: BigInt(500),
    symbol: 'XLM',
    isError: false,
    format: (v: bigint) => `${v.toString()} XLM`,
  }),
  useMemberRegistration: () => ({
    registerMember: mockRegisterMember,
    isPending: false,
    error: mockRegistrationError,
    isSuccess: false,
  }),
}))

vi.mock('@/hooks/useRequireMember', () => ({
  useRedirectIfMember: () => ({ isResolving: false }),
}))

describe('wallet-errors shared mapping (#823)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRegistrationError = null
    mockWalletConnected = false
    mockWalletAddress = null
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    ['numeric code -1', { code: -1, message: 'rejected' }, 'USER_REJECTED'],
    ['numeric code -4', { code: -4, message: 'closed' }, 'USER_REJECTED'],
    ['EIP-1193 code 4001', { code: 4001, message: 'User rejected' }, 'USER_REJECTED'],
    ['string code USER_REJECTED', { code: 'USER_REJECTED' }, 'USER_REJECTED'],
    ['message declined', new Error('User declined access'), 'USER_REJECTED'],
    ['numeric code -2', { code: -2 }, 'EXTENSION_NOT_FOUND'],
    ['string code EXTENSION_NOT_FOUND', { code: 'EXTENSION_NOT_FOUND' }, 'EXTENSION_NOT_FOUND'],
    ['message not installed', new Error('Freighter is not installed'), 'EXTENSION_NOT_FOUND'],
    ['numeric code -3', { code: -3 }, 'NETWORK_MISMATCH'],
    ['string code NETWORK_MISMATCH', { code: 'NETWORK_MISMATCH' }, 'NETWORK_MISMATCH'],
    ['message network mismatch', new Error('Wallet network mismatch'), 'NETWORK_MISMATCH'],
    ['code WALLET_LOCKED', { code: 'WALLET_LOCKED' }, 'WALLET_LOCKED'],
    ['message wallet locked', 'Your wallet is locked', 'WALLET_LOCKED'],
    ['code TIMEOUT', { code: 'TIMEOUT' }, 'SIGNING_TIMEOUT'],
    ['message timed out', new Error('Signing timed out'), 'SIGNING_TIMEOUT'],
    ['unknown error', new Error('Something completely unexpected'), 'UNKNOWN'],
    ['null input', null, 'UNKNOWN'],
  ])('classifies %s as %s', (_label, input, expected) => {
    expect(classifyWalletKitError(input)).toBe(expected)
  })

  it('uses custom fallback for unknown errors and canonical text for known codes', () => {
    expect(mapWalletKitError(new Error('weird failure'), 'Custom fallback')).toBe('Custom fallback')
    expect(mapWalletKitError(null)).toBe('Could not complete the wallet request. Please try again.')
    expect(mapWalletKitError(Object.assign(new Error('declined'), { code: -4 }))).toBe(
      'Wallet request was cancelled. Approve the prompt in your wallet to continue.'
    )
  })

  it.each([
    ['user rejected', Object.assign(new Error('User rejected request'), { code: -4 })],
    ['extension not found', Object.assign(new Error('Extension not found'), { code: -2 })],
    ['network mismatch', Object.assign(new Error('Wrong network'), { code: -3 })],
  ])(
    'ConnectButton and RegisterPage produce identical messages for %s',
    async (_label, walletError) => {
      const user = userEvent.setup()

      // 1. ConnectButton via kit connect rejection
      mockConnectWithKit.mockRejectedValueOnce(walletError)
      const { unmount } = render(<ConnectButton />)
      await user.click(screen.getByRole('button', { name: 'More wallets' }))
      await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
      const connectButtonMsg = vi.mocked(toast.error).mock.calls[0][0]
      unmount()

      vi.mocked(toast.error).mockClear()

      // 2. RegisterPage surfacing the same wallet error
      mockRegistrationError = walletError
      const RegisterPage = (await import('@/app/register/page')).default
      render(<RegisterPage />)
      await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(1))
      const registerPageMsg = vi.mocked(toast.error).mock.calls[0][0]

      expect(connectButtonMsg).toBe(registerPageMsg)
      expect(connectButtonMsg).toBe(mapWalletKitError(walletError))
    }
  )

  it('ConnectButton maps errors thrown by primary connect handler', async () => {
    const user = userEvent.setup()
    mockConnect.mockRejectedValueOnce(new Error('Extension not found'))
    render(<ConnectButton />)
    await user.click(screen.getByRole('button', { name: 'Connect Wallet' }))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        'Wallet extension not found. Please install or enable a compatible Stellar wallet.'
      )
    )
  })

  it('ConnectButton renders connected account button and ConnectButton.Custom render prop', async () => {
    const user = userEvent.setup()
    mockWalletConnected = true
    mockWalletAddress = 'GABCDEFGHIJKLMNOPQRSTUVWXYZ234567ABCDEFGHIJKLMNOPQRSTUVW'

    const { unmount } = render(<ConnectButton />)
    const disconnectBtn = screen.getByRole('button')
    await user.click(disconnectBtn)
    expect(mockDisconnect).toHaveBeenCalledTimes(1)
    unmount()

    render(
      <ConnectButton.Custom>
        {({ account, authenticationStatus, openAccountModal }) => (
          <button type="button" onClick={openAccountModal}>
            {authenticationStatus}:{account?.address}
          </button>
        )}
      </ConnectButton.Custom>
    )
    expect(screen.getByRole('button')).toHaveTextContent(`authenticated:${mockWalletAddress}`)
  })
})
