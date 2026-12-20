export interface EstimatePayoffInput {
  /** Outstanding balance still owed, in stroops. */
  outstanding: bigint
  /** Total repaid so far, in stroops. */
  totalRepaid: bigint
  /** Epoch seconds of each prior repayment, oldest first. */
  repaymentTimes: number[]
  /** Epoch seconds the loan was disbursed — cadence anchor for a single repayment. */
  startTime: number
  /** Epoch seconds "now". */
  now: number
}

/**
 * Estimate when the loan will be fully repaid at the member's recent pace:
 * average repayment = total repaid / number of repayments, cadence from the
 * last up-to-three repayments (falling back to disbursement → first repayment
 * when only one exists). Returns null whenever no defensible estimate can be
 * formed — callers should hide the figure rather than guess.
 */
export function estimatePayoffDate(input: EstimatePayoffInput): Date | null {
  const { outstanding, totalRepaid, repaymentTimes, startTime, now } = input
  if (outstanding <= BigInt(0) || totalRepaid <= BigInt(0) || repaymentTimes.length === 0) {
    return null
  }
  const averageRepayment = totalRepaid / BigInt(repaymentTimes.length)
  if (averageRepayment <= BigInt(0)) {
    return null
  }
  const times = [...repaymentTimes].sort((a, b) => a - b)
  const intervalSeconds =
    times.length >= 2
      ? Math.round((times[times.length - 1] - times[0]) / (times.length - 1))
      : times[0] - startTime
  if (!Number.isFinite(intervalSeconds) || intervalSeconds <= 0) {
    return null
  }
  const remainingPayments = Number((outstanding + averageRepayment - BigInt(1)) / averageRepayment)
  return new Date((now + remainingPayments * intervalSeconds) * 1000)
}
