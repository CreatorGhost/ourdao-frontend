// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, expectTypeOf, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  useAdminActions,
  useDelegateVote,
  useMemberRegistration,
  useProposeTreasury,
  useStaking,
  useVoting,
  useWriteAction,
  type DaoTransactionResult,
} from '@/hooks/dao/writes'

const mockRegisterMember = vi.fn()
const mockStake = vi.fn()
const mockVoteOnLoanProposal = vi.fn()
const mockProposeTreasuryWithdrawal = vi.fn()
const mockPause = vi.fn()
const mockDelegateVote = vi.fn()

vi.mock('@/lib/wallet', () => ({
  useWallet: () => ({
    address: 'GALICE',
    isConnected: true,
    networkMismatch: false,
    signXDR: vi.fn(),
  }),
}))

vi.mock('@/lib/stellar', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/stellar')>()
  return {
    ...actual,
    getTransactionUrl: (hash: string) => `https://stellar.expert/explorer/testnet/tx/${hash}`,
  }
})

vi.mock('@/lib/dao-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dao-client')>()
  return {
    ...actual,
    daoWrite: () => ({
      registerMember: (...args: unknown[]) => mockRegisterMember(...args),
      stake: (...args: unknown[]) => mockStake(...args),
      voteOnLoanProposal: (...args: unknown[]) => mockVoteOnLoanProposal(...args),
      proposeTreasuryWithdrawal: (...args: unknown[]) => mockProposeTreasuryWithdrawal(...args),
      pause: (...args: unknown[]) => mockPause(...args),
      delegateVote: (...args: unknown[]) => mockDelegateVote(...args),
    }),
  }
})

vi.mock('@/hooks/dao/reads', () => ({
  useDAOStats: () => ({ isPaused: false }),
}))

vi.mock('react-hot-toast', () => ({
  default: Object.assign(vi.fn(), {
    success: vi.fn(),
    error: vi.fn(),
    loading: vi.fn(() => 'toast-id'),
    dismiss: vi.fn(),
  }),
}))

function mountHook<T>(hook: () => T) {
  let latest!: T
  function Harness() {
    latest = hook()
    return null
  }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <Harness />
    </QueryClientProvider>
  )
  return () => latest
}

describe('DaoTransactionResult shared write return type (#827)', () => {
  beforeEach(() => vi.clearAllMocks())
  afterEach(() => vi.clearAllMocks())

  it('returns a typed DaoTransactionResult from every write hook with status, hash, returnValue, and explorerUrl', async () => {
    mockRegisterMember.mockResolvedValue({ hash: 'tx-reg-1', returnValue: undefined })
    mockProposeTreasuryWithdrawal.mockResolvedValue({ hash: 'tx-prop-2', returnValue: 42 })
    mockDelegateVote.mockResolvedValue({ hash: 'tx-del-3', returnValue: undefined })

    const getReg = mountHook(useMemberRegistration)
    const getTreasury = mountHook(useProposeTreasury)
    const getDelegate = mountHook(useDelegateVote)

    let regResult!: DaoTransactionResult<void>
    await act(async () => {
      regResult = await getReg().registerMember()
    })
    expect(regResult).toEqual({
      status: 'confirmed',
      hash: 'tx-reg-1',
      returnValue: undefined,
      explorerUrl: 'https://stellar.expert/explorer/testnet/tx/tx-reg-1',
    })

    let proposalResult!: DaoTransactionResult<number | bigint>
    await act(async () => {
      proposalResult = await getTreasury().propose(BigInt(100), 'GDEST', 'ops', false)
    })
    expect(proposalResult).toEqual({
      status: 'confirmed',
      hash: 'tx-prop-2',
      returnValue: 42,
      explorerUrl: 'https://stellar.expert/explorer/testnet/tx/tx-prop-2',
    })

    let revokeResult!: DaoTransactionResult<void>
    await act(async () => {
      revokeResult = await getDelegate().revokeVote()
    })
    expect(revokeResult.status).toBe('confirmed')
    expect(revokeResult.hash).toBe('tx-del-3')
  })

  it('enforces compile-time DaoTransactionResult return types across write hooks', () => {
    type RunFn = ReturnType<typeof useWriteAction>['run']
    expectTypeOf<Parameters<RunFn>[0]>().toEqualTypeOf<string>()
    expectTypeOf<ReturnType<RunFn>>().toEqualTypeOf<Promise<DaoTransactionResult<unknown>>>()

    type RegisterReturn = ReturnType<ReturnType<typeof useMemberRegistration>['registerMember']>
    expectTypeOf<RegisterReturn>().toEqualTypeOf<Promise<DaoTransactionResult<void>>>()

    type StakeReturn = ReturnType<ReturnType<typeof useStaking>['stake']>
    expectTypeOf<StakeReturn>().toEqualTypeOf<Promise<DaoTransactionResult<void>>>()

    type VoteReturn = ReturnType<ReturnType<typeof useVoting>['voteOnProposal']>
    expectTypeOf<VoteReturn>().toEqualTypeOf<Promise<DaoTransactionResult<void>>>()

    type PauseReturn = ReturnType<ReturnType<typeof useAdminActions>['pause']>
    expectTypeOf<PauseReturn>().toEqualTypeOf<Promise<DaoTransactionResult<void>>>()

    type ProposeTreasuryReturn = ReturnType<ReturnType<typeof useProposeTreasury>['propose']>
    expectTypeOf<ProposeTreasuryReturn>().toEqualTypeOf<
      Promise<DaoTransactionResult<number | bigint>>
    >()
  })
})
