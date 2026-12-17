import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { z } from 'zod'
import { logger } from '@/lib/logger'

// clsx alone only concatenates — it doesn't know that e.g. bg-white and
// bg-primary conflict, so which one visually wins depends on Tailwind's
// generated stylesheet order, not on which is later in the className
// string. twMerge resolves same-property conflicts by source order
// instead, so a caller's override classes reliably win over a component's
// own defaults (e.g. Button's default variant bg-primary/text-primary-foreground).
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Format a Soroban token amount (Stellar assets use 7 decimals) for display.
// Keeps full integer precision via BigInt; trims trailing fractional zeros.
//
// `decimals` is the token's actual precision (7 for Stellar assets);
// `displayDecimals` is how many fractional digits to *show* — a separate,
// named concern rather than a magic number buried in the slice call. When a
// value is non-zero but rounds away to nothing at display precision, this
// returns a "<0.0001"-style lower bound instead of the bare string '0', so
// the UI never claims a non-empty balance is empty (#61).
//
// **Input contract**: `value` must be a BigInt or an integer string (i.e. a
// Soroban stroop amount). Fractional strings like `"1.5"` and non-integer
// numbers are rejected with an error rather than silently truncated. If a
// caller legitimately has a decimal string (e.g. from a form field), it must
// be converted to stroops first via `parseToken`.
//
// On any formatting failure the function returns `'—'` (an em-dash) so the
// result is visually distinguishable from a genuine zero balance, and logs
// the failure for diagnosis.
//
// **Why this doesn't use Intl.NumberFormat (#248):** Intl.NumberFormat
// operates on JS `number`, which loses precision above 2^53 — a real risk
// for large stroop-denominated treasury/loan amounts. Swapping the BigInt
// division above for Intl.NumberFormat would reintroduce exactly the float
// rounding this function exists to avoid. `whole`/`frac` below stay
// string-built via BigInt arithmetic; grouping separators are deliberately
// left off for now rather than risking a subtle precision regression for a
// cosmetic thousands-separator. See docs/i18n-decision.md.
export function formatToken(
  value: bigint | string,
  {
    decimals = 7,
    displayDecimals = 4,
    symbol,
  }: { decimals?: number; displayDecimals?: number; symbol?: string } = {}
): string {
  try {
    if (typeof value === 'string') {
      // Reject fractional strings — BigInt("1.5") throws, and the old
      // split('.')[0] silently truncated. Exponent notation (e.g. "1e7") is
      // also rejected since BigInt doesn't accept it.
      if (value.includes('.')) {
        throw new Error(
          `formatToken received a fractional string "${value}". ` +
            'Convert to stroops with parseToken before calling formatToken.'
        )
      }
      if (/[eE]/.test(value)) {
        throw new Error(
          `formatToken received exponent notation "${value}". ` +
            'Pass an integer string or BigInt instead.'
        )
      }
    }

    const v = typeof value === 'bigint' ? value : BigInt(value || '0')
    const neg = v < BigInt(0)
    const abs = neg ? -v : v
    const base = BigInt(10) ** BigInt(decimals)
    const whole = (abs / base).toString()
    const fracFull = (abs % base).toString().padStart(decimals, '0')
    const frac = fracFull.slice(0, displayDecimals).replace(/0+$/, '')

    if (whole === '0' && !frac && abs > BigInt(0)) {
      const bound = displayDecimals > 0 ? `0.${'0'.repeat(displayDecimals - 1)}1` : '1'
      const formatted = `${neg ? '-' : ''}<${bound}`
      return symbol ? `${formatted} ${symbol}` : formatted
    }

    const formatted = `${neg ? '-' : ''}${whole}${frac ? '.' + frac : ''}`
    return symbol ? `${formatted} ${symbol}` : formatted
  } catch (err) {
    logger.error('formatToken failed', { err, value, decimals, displayDecimals })
    return '—'
  }
}

// Mirrors the contract's cap (loans.rs): treasury * ratio / BASIS_POINTS.
export function computeMaxLoan(treasury: bigint, ratioBasisPoints: number): bigint {
  return (treasury * BigInt(ratioBasisPoints)) / BigInt(10000)
}

// Format dates to readable format.
//
// Follows the browser's own locale (navigator.language) rather than
// hardcoding 'en-US' — a member outside the US previously saw US-style
// month/day ordering regardless of their own locale settings (#248). When
// `navigator` isn't available (SSR / server components), we pass `undefined`
// to toLocaleDateString, which falls back to the runtime's default locale
// instead of forcing US formatting.
//
// This is a locale fix, not an i18n adoption — the surrounding UI strings
// are still English-only, a deliberate scoping decision documented in
// docs/i18n-decision.md.
export function formatDate(timestamp: number | string | Date): string {
  try {
    let date: Date
    if (typeof timestamp === 'number') {
      // If it's a unix timestamp (seconds), convert to milliseconds
      date = timestamp < 10000000000 ? new Date(timestamp * 1000) : new Date(timestamp)
    } else if (typeof timestamp === 'string') {
      date = new Date(timestamp)
    } else {
      date = timestamp
    }

    if (isNaN(date.getTime())) {
      return 'Invalid date'
    }

    const locale = typeof navigator !== 'undefined' ? navigator.language : undefined

    return date.toLocaleDateString(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return 'Invalid date'
  }
}

// Format a basis-points consensus threshold (e.g. 5150 → "51.50%").
// Trims trailing zeros so whole-number thresholds stay clean ("51%", not "51.00%").
export function formatThreshold(basisPoints: number): string {
  const pct = basisPoints / 100
  return pct % 1 === 0 ? `${pct}%` : `${pct.toFixed(2)}%`
}

// Format a duration in seconds as whole years or days ("1 year", "90 days").
export function formatDuration(seconds: number): string {
  const days = Math.round(seconds / 86400)
  if (days >= 365 && days % 365 === 0) {
    const years = days / 365
    return `${years} ${years === 1 ? 'year' : 'years'}`
  }
  return `${days} ${days === 1 ? 'day' : 'days'}`
}

// Calculate percentage for voting results
export function calculatePercentage(votes: number, totalVotes: number): number {
  if (totalVotes === 0) return 0
  return Math.round((votes / totalVotes) * 100)
}

// Parse a decimal string into a Soroban token amount (BigInt, 7-decimal default).
// Inverse of formatToken; splits on the decimal point instead of doing
// floating-point math, so precision isn't lost for large amounts.
export function parseToken(value: string, decimals: number = 7): bigint {
  try {
    const cleanValue = value.trim()
    if (!cleanValue || isNaN(Number(cleanValue))) {
      throw new Error('Invalid number')
    }
    // Strip the sign and negate the combined total at the end, rather than
    // negating just the whole part — BigInt has no negative zero, so
    // `BigInt('-0')` collapses to 0n and `BigInt('-5') * base + positiveFrac`
    // computes the wrong magnitude for any negative value with a fractional
    // part (e.g. "-5.25" previously round-tripped to -4.75).
    const neg = cleanValue.startsWith('-')
    const abs = neg ? cleanValue.slice(1) : cleanValue
    const [wholePart, fracPart = ''] = abs.split('.')
    const base = BigInt(10) ** BigInt(decimals)
    const whole = BigInt(wholePart || '0') * base
    const frac = BigInt((fracPart + '0'.repeat(decimals)).slice(0, decimals) || '0')
    const total = whole + frac
    return neg ? -total : total
  } catch {
    return BigInt(0)
  }
}

/**
 * Compute a SHA-256 commitment matching the contract's `privacy.rs`:
 *   sha256(support_byte ++ salt)
 *
 * `support` – true = aye, false = nay
 * `salt`    – 32 cryptographically random bytes (via crypto.getRandomValues)
 *
 * Returns { commitment: Uint8Array (32 bytes), salt: Uint8Array (32 bytes) }.
 */
export async function generateCommitment(support: boolean): Promise<{
  commitment: Uint8Array
  salt: Uint8Array
}> {
  const salt = new Uint8Array(32)
  crypto.getRandomValues(salt)

  const preimage = new Uint8Array(33)
  preimage[0] = support ? 1 : 0
  preimage.set(salt, 1)

  const hashBuffer = await crypto.subtle.digest('SHA-256', preimage)
  const commitment = new Uint8Array(hashBuffer)

  return { commitment, salt }
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 Bytes'
  const k = 1024
  const sizes = ['Bytes', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}

const SALT_STORAGE_KEY = 'ourdao-commit-salt'

/**
 * Persist the salt for a proposal so the voter can reveal later.
 * Losing this salt forfeits the vote permanently.
 */
export function storeCommitSalt(proposalId: number, salt: Uint8Array): void {
  const map = loadSaltMap()
  map[proposalId] = Array.from(salt)
  localStorage.setItem(SALT_STORAGE_KEY, JSON.stringify(map))
}

/** Retrieve a previously stored salt for a proposal, or null. */
export function loadCommitSalt(proposalId: number): Uint8Array | null {
  const map = loadSaltMap()
  const arr = map[proposalId]
  return arr ? new Uint8Array(arr) : null
}

/** A commit salt is 32 bytes; anything else in storage is treated as corrupt. */
const COMMIT_SALT_LENGTH = 32

const SaltMapSchema = z.record(
  z.string(),
  z.array(z.number().int().min(0).max(255)).length(COMMIT_SALT_LENGTH)
)

/**
 * Reads the stored salt map. A missing, non-JSON or malformed value yields an
 * empty map, so a corrupted entry can never produce a wrong salt.
 */
function loadSaltMap(): Record<string, number[]> {
  try {
    const raw = localStorage.getItem(SALT_STORAGE_KEY)
    if (!raw) return {}
    const parsed = SaltMapSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : {}
  } catch {
    return {}
  }
}

const saltBackupSchema = z.object({
  proposalId: z.number(),
  address: z.string(),
  salt: z.string().regex(/^[0-9a-f]{64}$/i, 'Salt must be a 64-character hex string'),
})

export type SaltBackupInput = z.infer<typeof saltBackupSchema>

/**
 * Validates and parses an exported salt backup JSON string (#572).
 *
 * Enforces:
 * - Valid JSON matching saltBackupSchema:
 *   - proposalId: number
 *   - address: string
 *   - salt: exactly 64 hexadecimal characters (representing 32 bytes)
 * - Verification against expected proposalId and address when provided
 *
 * Time Complexity: O(1) (fixed 64-character hex string, 32 bytes)
 * Space Complexity: O(1) (allocates fixed 32-byte Uint8Array)
 *
 * @throws {Error} if format is invalid, proposalId mismatches, or address mismatches
 */
export function parseSaltBackup(
  raw: string,
  expected?: { proposalId?: number; address?: string }
): Uint8Array {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(raw)
  } catch {
    throw new Error('Invalid salt file format')
  }

  const result = saltBackupSchema.safeParse(parsedJson)
  if (!result.success) {
    throw new Error('Invalid salt file format')
  }

  const data = result.data

  if (expected?.proposalId !== undefined && data.proposalId !== expected.proposalId) {
    throw new Error('Salt file is for a different proposal')
  }

  if (expected?.address !== undefined && expected.address && data.address !== expected.address) {
    throw new Error('Salt file is for a different address')
  }

  const saltArray = new Uint8Array(32)
  for (let i = 0; i < 32; i++) {
    saltArray[i] = parseInt(data.salt.slice(i * 2, i * 2 + 2), 16)
  }

  return saltArray
}
