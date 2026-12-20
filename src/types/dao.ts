export interface Member {
  memberAddress: string
  status: MemberStatus
  joinDate: number
  contributionAmount: bigint
  shareBalance: bigint | null
  hasActiveLoan: boolean
  lastLoanDate: number
}

export enum MemberStatus {
  ACTIVE_MEMBER = 1,
  INACTIVE_MEMBER = 2,
}

export interface Loan {
  id: number
  borrower: string
  amount: bigint
  interestRate: number
  repaymentTerm: number
  startTime: number
  endTime: number
  amountPaid: bigint
  totalInterest: bigint
  isActive: boolean
  collateralAmount: bigint
}

export interface DAOStats {
  totalMembers: number
  activeMembers: number
  totalLoans: number
  activeLoans: number
  treasuryBalance: bigint
  totalYieldGenerated: bigint
  totalRestaked: bigint
}

export interface DaoSummary {
  totalMembers: number
  activeMembers: number
  treasuryBalance: bigint
  totalLoansIssued: number
  consensusThreshold: number
  isPaused: boolean
}

export interface MemberOverview {
  address: string
  status: MemberStatus
  joinDate: number
  contributionAmount: bigint
  shareBalance: bigint
  hasActiveLoan: boolean
  pendingYield: bigint
  /**
   * Lifetime loan records for this member. Absent/undefined for a brand-new
   * member the contract has never written a loan for (#746) — callers must
   * treat it as an empty list rather than assuming an array.
   */
  loanHistory?: unknown[]
}

export interface UserData {
  isConnected: boolean
  address?: string
  isLoading: boolean
  isMember: boolean
  isAdmin: boolean
  member?: Member
  ensName?: string
  /** `null` when the member's stake is unknown (read failed or still loading). */
  votingWeight: number | null
  pendingYield: bigint
  hasActiveLoan: boolean
  loans: Loan[]
  /** The member's on-chain data failed to load (as opposed to being absent). */
  isError?: boolean
  /** The member's loan history failed to load from the indexer. */
  loansError?: boolean
  /** Refetch whichever member reads are in an error state. */
  refetch?: () => void
}
