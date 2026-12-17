/**
 * Shared Stellar Wallets Kit / Freighter error-to-message mapping (#823).
 *
 * Single source of truth consumed by both wallet connection flows
 * (`WalletProvider` / `ConnectButton`) and page-level wallet error surfaces
 * (`src/app/register/page.tsx`) so identical wallet error codes always
 * produce identical user-facing wording.
 */

export type WalletKitErrorCode =
  | 'USER_REJECTED'
  | 'EXTENSION_NOT_FOUND'
  | 'NETWORK_MISMATCH'
  | 'WALLET_LOCKED'
  | 'SIGNING_TIMEOUT'
  | 'UNKNOWN'

const WALLET_ERROR_MESSAGES: Record<Exclude<WalletKitErrorCode, 'UNKNOWN'>, string> = {
  USER_REJECTED: 'Wallet request was cancelled. Approve the prompt in your wallet to continue.',
  EXTENSION_NOT_FOUND:
    'Wallet extension not found. Please install or enable a compatible Stellar wallet.',
  NETWORK_MISMATCH:
    'Wallet network mismatch. Switch your wallet to the network required by this app and try again.',
  WALLET_LOCKED: 'Your wallet is locked. Unlock your wallet extension and try again.',
  SIGNING_TIMEOUT: 'Wallet request timed out. Please try again.',
}

const DEFAULT_FALLBACK_MESSAGE = 'Could not complete the wallet request. Please try again.'

interface ErrorShape {
  code?: unknown
  message?: unknown
  name?: unknown
}

function extractErrorDetails(error: unknown): { code: string | number | null; message: string } {
  if (typeof error === 'string') {
    return { code: null, message: error }
  }
  if (error instanceof Error) {
    const withCode = error as Error & { code?: unknown }
    const code =
      typeof withCode.code === 'string' || typeof withCode.code === 'number' ? withCode.code : null
    return { code, message: error.message }
  }
  if (error && typeof error === 'object') {
    const shaped = error as ErrorShape
    const code =
      typeof shaped.code === 'string' || typeof shaped.code === 'number' ? shaped.code : null
    const message = typeof shaped.message === 'string' ? shaped.message : ''
    return { code, message }
  }
  return { code: null, message: '' }
}

/**
 * Classifies a raw wallet-kit / Freighter error (Error, string, or plain
 * `{ code, message }` rejection object) into a normalized {@link WalletKitErrorCode}.
 */
export function classifyWalletKitError(error: unknown): WalletKitErrorCode {
  const { code, message } = extractErrorDetails(error)
  const normalizedCode = typeof code === 'string' ? code.trim().toUpperCase() : code
  const text = message.toLowerCase()

  // Known Stellar Wallets Kit / EIP-1193 / Freighter numeric and string codes
  if (
    normalizedCode === -1 ||
    normalizedCode === -4 ||
    normalizedCode === 4001 ||
    normalizedCode === 'USER_REJECTED' ||
    normalizedCode === 'REJECTED' ||
    normalizedCode === 'ACTION_REJECTED' ||
    normalizedCode === 'CANCELLED'
  ) {
    return 'USER_REJECTED'
  }
  if (
    normalizedCode === -2 ||
    normalizedCode === 'EXTENSION_NOT_FOUND' ||
    normalizedCode === 'WALLET_NOT_FOUND' ||
    normalizedCode === 'NOT_INSTALLED'
  ) {
    return 'EXTENSION_NOT_FOUND'
  }
  if (
    normalizedCode === -3 ||
    normalizedCode === 'NETWORK_MISMATCH' ||
    normalizedCode === 'WRONG_NETWORK'
  ) {
    return 'NETWORK_MISMATCH'
  }
  if (normalizedCode === 'WALLET_LOCKED' || normalizedCode === 'LOCKED') {
    return 'WALLET_LOCKED'
  }
  if (normalizedCode === 'TIMEOUT' || normalizedCode === 'SIGNING_TIMEOUT') {
    return 'SIGNING_TIMEOUT'
  }

  // Fallback message-pattern matching
  if (
    /user\s*(declined|rejected|denied|cancel)|rejected\s+by\s+user|declined|closed|cancel(l)?ed/.test(
      text
    )
  ) {
    return 'USER_REJECTED'
  }
  if (
    /not\s+installed|extension\s+not\s+found|no\s+extension|wallet\s+not\s+found|freighter\s+is\s+not/.test(
      text
    )
  ) {
    return 'EXTENSION_NOT_FOUND'
  }
  if (/network\s*mismatch|wrong\s+network|different\s+network|passphrase\s+mismatch/.test(text)) {
    return 'NETWORK_MISMATCH'
  }
  if (/wallet\s+is\s+locked|unlock\s+your\s+wallet|account\s+locked/.test(text)) {
    return 'WALLET_LOCKED'
  }
  if (/timed?\s*out|timeout/.test(text)) {
    return 'SIGNING_TIMEOUT'
  }

  return 'UNKNOWN'
}

/**
 * Translates any wallet-kit / Freighter error into a consistent, user-facing
 * message. Unknown errors fall back to `fallback` (or a generic message).
 */
export function mapWalletKitError(
  error: unknown,
  fallback: string = DEFAULT_FALLBACK_MESSAGE
): string {
  const code = classifyWalletKitError(error)
  if (code !== 'UNKNOWN') {
    return WALLET_ERROR_MESSAGES[code]
  }
  return fallback
}
