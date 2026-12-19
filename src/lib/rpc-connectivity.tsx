'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { isContractConfigured, server } from '@/lib/stellar'

export type RpcStatus = 'connected' | 'outage'

export interface RpcConnectivityContextValue {
  rpcStatus: RpcStatus
  reportRpcError: (error: unknown) => void
  reportRpcSuccess: () => void
}

const DEFAULT_PROBE_INTERVAL_MS = 5000

const TRANSIENT_RPC_ERROR_RE =
  /timed out|timeout|failed to fetch|networkerror|load failed|network request failed|econnrefused|econnreset|enotfound|etimedout|502|503|504|429|bad gateway|service unavailable|gateway timeout|fetch failed|network error/i

const NON_RPC_ERROR_RE =
  /user rejected|rejected|cancelled|canceled|wallet|freighter|network mismatch|not connected/i

/**
 * Distinguishes transient Stellar RPC / network connectivity failures from
 * contract errors and wallet-disconnect or user-rejection events (#820).
 */
export function isRpcConnectivityError(error: unknown): boolean {
  if (!error) return false

  if (typeof error === 'object' && error !== null) {
    const maybeRetryable = (error as { retryable?: unknown }).retryable
    if (maybeRetryable === true) return true

    const name = (error as { name?: unknown }).name
    if (name === 'InvokeError' || name === 'TransactionPendingError') {
      return false
    }
  }

  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : String((error as { message?: unknown })?.message ?? '')

  if (!message || NON_RPC_ERROR_RE.test(message)) {
    return false
  }

  return TRANSIENT_RPC_ERROR_RE.test(message)
}

async function defaultCheckHealth(): Promise<boolean> {
  if (!isContractConfigured()) return true
  try {
    const health = await server.getHealth()
    return !health || health.status === 'healthy' || typeof health === 'object'
  } catch {
    return false
  }
}

const RpcConnectivityContext = createContext<RpcConnectivityContextValue>({
  rpcStatus: 'connected',
  reportRpcError: () => {},
  reportRpcSuccess: () => {},
})

export function RpcConnectivityProvider({
  children,
  checkHealth = defaultCheckHealth,
  probeIntervalMs = DEFAULT_PROBE_INTERVAL_MS,
  onRecovered,
}: {
  children: ReactNode
  checkHealth?: () => Promise<boolean>
  probeIntervalMs?: number
  onRecovered?: () => void
}) {
  const [rpcStatus, setRpcStatus] = useState<RpcStatus>('connected')
  const statusRef = useRef<RpcStatus>('connected')
  const probingRef = useRef(false)
  const onRecoveredRef = useRef(onRecovered)

  useEffect(() => {
    onRecoveredRef.current = onRecovered
  }, [onRecovered])

  const markConnected = useCallback(() => {
    if (statusRef.current === 'outage') {
      statusRef.current = 'connected'
      setRpcStatus('connected')
      onRecoveredRef.current?.()
    }
  }, [])

  const reportRpcError = useCallback((error: unknown) => {
    if (!isRpcConnectivityError(error)) return
    if (statusRef.current !== 'outage') {
      statusRef.current = 'outage'
      setRpcStatus('outage')
    }
  }, [])

  const reportRpcSuccess = useCallback(() => {
    markConnected()
  }, [markConnected])

  useEffect(() => {
    if (rpcStatus !== 'outage') return

    let cancelled = false

    const probe = async () => {
      if (cancelled || probingRef.current) return
      probingRef.current = true
      try {
        const healthy = await checkHealth()
        if (!cancelled && healthy) {
          markConnected()
        }
      } catch {
        /* still in outage */
      } finally {
        probingRef.current = false
      }
    }

    const intervalId = setInterval(() => {
      void probe()
    }, probeIntervalMs)

    const handleOnline = () => {
      void probe()
    }

    const handleVisibilityChange = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void probe()
      }
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('online', handleOnline)
      window.addEventListener('focus', handleOnline)
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    return () => {
      cancelled = true
      clearInterval(intervalId)
      if (typeof window !== 'undefined') {
        window.removeEventListener('online', handleOnline)
        window.removeEventListener('focus', handleOnline)
      }
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }, [rpcStatus, checkHealth, probeIntervalMs, markConnected])

  const value = useMemo<RpcConnectivityContextValue>(
    () => ({
      rpcStatus,
      reportRpcError,
      reportRpcSuccess,
    }),
    [rpcStatus, reportRpcError, reportRpcSuccess]
  )

  return <RpcConnectivityContext.Provider value={value}>{children}</RpcConnectivityContext.Provider>
}

export function useRpcConnectivity(): RpcConnectivityContextValue {
  return useContext(RpcConnectivityContext)
}
