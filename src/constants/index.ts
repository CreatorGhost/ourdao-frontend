/** Basis-point denominator. A genuine constant, not a policy value. */
export const BASIS_POINTS = 10000

/**
 * Pre-load fallbacks for values the contract owns. Every one has an on-chain
 * counterpart (`get_loan_policy` / `get_consensus_threshold`) that an admin can
 * change via `set_loan_policy` / `set_consensus_threshold`, so never compute
 * against these once the policy has loaded: use `resolveLoanPolicy` /
 * `useLoanPolicy`, which prefer the chain's values.
 */
export const LOAN_POLICY_FALLBACKS = {
  minInterestRate: 500, // 5% in basis points
  maxInterestRate: 2000, // 20% in basis points
  maxLoanDuration: 365 * 24 * 60 * 60, // 1 year in seconds
  consensusThreshold: 5100, // 51%
} as const

/**
 * Governance periods the contract enforces but does not expose through any
 * view, so they cannot be read yet. They are assumptions and may drift from
 * the chain; replace with a contract read as soon as one exists.
 */
export const GOVERNANCE_PERIOD_FALLBACKS = {
  editingPeriod: 3 * 24 * 60 * 60, // 3 days in seconds
  votingPeriod: 7 * 24 * 60 * 60, // 7 days in seconds
} as const

export const MEMBER_STATUS_LABELS = {
  1: 'Active Member',
  2: 'Inactive Member',
} as const

// A non-member has no contract record at all, so there is no status code for it.
export const NON_MEMBER_LABEL = 'Non-Member'

export const PROPOSAL_STATUS_LABELS = {
  0: 'Pending',
  1: 'In Editing',
  2: 'In Voting',
  3: 'Approved',
  4: 'Rejected',
  5: 'Executed',
  7: 'Awaiting Funds',
  8: 'Expired',
  9: 'Cancelled',
} as const

/** Approved by vote, but the treasury was too small to pay out; the contract
 *  keeps the proposal as `ApprovedPendingDisbursement` until it is funded. */
export const PROPOSAL_STATUS_AWAITING_FUNDS = 7

/** Closed without a decision: the voting period lapsed, or it was cancelled. */
export const PROPOSAL_STATUS_EXPIRED = 8
export const PROPOSAL_STATUS_CANCELLED = 9

/** Parse a comma-separated gateway list, dropping blanks and adding a trailing
 *  slash so `${gateway}${cid}` is always well-formed. No gateway is assumed:
 *  deployments must configure the same provider they use for document reads. */
export function parseGatewayList(raw: string | undefined): string[] {
  const list = (raw ?? '')
    .split(',')
    .map((g) => g.trim())
    .filter(Boolean)
    .map((g) => (g.endsWith('/') ? g : `${g}/`))
  return list
}

/** Read gateways in priority order; NEXT_PUBLIC_IPFS_GATEWAY may list several. */
export const IPFS_GATEWAYS = parseGatewayList(process.env.NEXT_PUBLIC_IPFS_GATEWAY)

/** Primary gateway, used for links shown to the user. */
export const IPFS_GATEWAY = IPFS_GATEWAYS[0]

/** Give up on one gateway after this long and move on to the next. */
export const IPFS_GATEWAY_TIMEOUT_MS = 10_000

/** Query freshness and polling are intentionally aligned with one policy. */
export const QUERY_STALE_TIME_MS = 60_000
export const QUERY_REFRESH_INTERVAL_MS = 60_000

/**
 * Freshness for reads that are expensive to compute and change rarely (#775):
 * the multi-call contract stats read and the backend's daily aggregates. A
 * window focus or a mount refetches such a read only once it is older than
 * this; a write or a live event that invalidates its key still refetches it at
 * once (invalidation ignores `staleTime`).
 */
export const SLOW_QUERY_STALE_TIME_MS = 5 * 60_000
