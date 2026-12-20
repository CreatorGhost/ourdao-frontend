import { parseToken } from '@/lib/utils'

export type AmountValidation = { valid: true; amount: bigint } | { valid: false; error: string }

/**
 * Shared client-side check for a positive token amount typed as text.
 * Both the loan-request form and the repayment form call this so their
 * minimum-amount rules and rounding behaviour cannot drift apart (#744).
 * Cap checks (maximum loan, outstanding balance) stay with each caller.
 */
export function validatePositiveAmount(input: string): AmountValidation {
  const trimmed = input.trim()
  if (!trimmed) {
    return { valid: false, error: 'Enter an amount' }
  }
  if (isNaN(Number(trimmed))) {
    return { valid: false, error: 'Enter a valid number' }
  }
  const amount = parseToken(trimmed)
  if (amount <= BigInt(0)) {
    return { valid: false, error: 'Amount must be greater than zero' }
  }
  return { valid: true, amount }
}
