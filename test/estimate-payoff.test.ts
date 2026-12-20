import { describe, expect, it } from 'vitest'
import { estimatePayoffDate } from '@/lib/payoff'

describe('estimatePayoffDate (#743)', () => {
  it('returns null when there are no prior repayments', () => {
    expect(
      estimatePayoffDate({
        outstanding: 1_000n,
        totalRepaid: 0n,
        repaymentTimes: [],
        startTime: 0,
        now: 0,
      })
    ).toBeNull()
  })

  it('returns null when the loan is already fully repaid', () => {
    expect(
      estimatePayoffDate({
        outstanding: 0n,
        totalRepaid: 1_100n,
        repaymentTimes: [100],
        startTime: 0,
        now: 0,
      })
    ).toBeNull()
  })

  it('uses the disbursement-to-first-repayment interval for a single repayment', () => {
    const date = estimatePayoffDate({
      outstanding: 1_000n,
      totalRepaid: 100n,
      repaymentTimes: [1_000],
      startTime: 900,
      now: 1_100,
    })
    // average = 100 → 10 payments left, 100s apart → 1_100 + 10*100 = 2_100s
    expect(date).toEqual(new Date(2_100_000))
  })

  it('averages repayments and takes cadence from the recent window', () => {
    const date = estimatePayoffDate({
      outstanding: 250n,
      totalRepaid: 300n,
      repaymentTimes: [100, 200, 400],
      startTime: 0,
      now: 500,
    })
    // average = 100 → ceil(250/100) = 3 payments, cadence = (400-100)/2 = 150s
    expect(date).toEqual(new Date(950_000))
  })

  it('ignores repayments older than the last three when estimating cadence', () => {
    const date = estimatePayoffDate({
      outstanding: 100n,
      totalRepaid: 500n,
      repaymentTimes: [0, 10, 40, 50, 100],
      startTime: 0,
      now: 0,
    })
    // last three: 40, 50, 100 → cadence (100-40)/2 = 30s; average = 100 → 1 payment left
    expect(date).toEqual(new Date(30_000))
  })

  it('returns null when the repayment cadence cannot be determined', () => {
    expect(
      estimatePayoffDate({
        outstanding: 100n,
        totalRepaid: 100n,
        repaymentTimes: [900],
        startTime: 900,
        now: 1_000,
      })
    ).toBeNull()
  })
})
