import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { validatePositiveAmount } from '@/lib/loan-amount-validation'

describe('validatePositiveAmount (#744)', () => {
  it('rejects an empty or blank amount', () => {
    expect(validatePositiveAmount('')).toEqual({
      valid: false,
      error: 'Enter an amount',
    })
    expect(validatePositiveAmount('   ')).toEqual({
      valid: false,
      error: 'Enter an amount',
    })
  })

  it('rejects non-numeric input', () => {
    expect(validatePositiveAmount('abc')).toEqual({
      valid: false,
      error: 'Enter a valid number',
    })
  })

  it('rejects zero and negative amounts', () => {
    expect(validatePositiveAmount('0')).toEqual({
      valid: false,
      error: 'Amount must be greater than zero',
    })
    expect(validatePositiveAmount('-5')).toEqual({
      valid: false,
      error: 'Amount must be greater than zero',
    })
  })

  it('rejects amounts that round down to zero at token precision', () => {
    // parseFloat('0.000000001') > 0, so the request form used to accept this
    // while parseToken produced 0n — the rounding divergence #744 removes.
    expect(validatePositiveAmount('0.000000001')).toEqual({
      valid: false,
      error: 'Amount must be greater than zero',
    })
  })

  it('parses a valid amount into stroops without float rounding', () => {
    expect(validatePositiveAmount('1.5')).toEqual({ valid: true, amount: 15_000_000n })
    expect(validatePositiveAmount('  1100  ')).toEqual({ valid: true, amount: 11_000_000_000n })
  })

  it('is the validation function used by both the request and repayment forms', () => {
    const read = (relative: string) =>
      readFileSync(fileURLToPath(new URL(`../src/${relative}`, import.meta.url)), 'utf8')
    expect(read('app/(app)/loans/request/page.tsx')).toContain('validatePositiveAmount(')
    expect(read('app/(app)/loans/[id]/page.tsx')).toContain('validatePositiveAmount(')
  })
})
