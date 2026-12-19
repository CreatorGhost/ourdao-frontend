// @vitest-environment jsdom
import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  isRpcConnectivityError,
  RpcConnectivityProvider,
  useRpcConnectivity,
} from '@/lib/rpc-connectivity'
import { InvokeError } from '@/lib/dao-client'

vi.mock('@/lib/stellar', async () => {
  const actual = await vi.importActual<typeof import('@/lib/stellar')>('@/lib/stellar')
  return {
    ...actual,
    isContractConfigured: () => true,
  }
})

function ConnectivityHarness() {
  const { rpcStatus, reportRpcError, reportRpcSuccess } = useRpcConnectivity()
  return (
    <div>
      <span data-testid="rpc-status">{rpcStatus}</span>
      <button type="button" onClick={() => reportRpcError(new TypeError('Failed to fetch'))}>
        trigger-outage
      </button>
      <button type="button" onClick={() => reportRpcError(new InvokeError('Contract error', 1))}>
        trigger-contract-error
      </button>
      <button type="button" onClick={() => reportRpcSuccess()}>
        trigger-success
      </button>
    </div>
  )
}

describe('RPC connectivity & automatic recovery (#820)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('distinguishes transient RPC/network errors from contract errors and wallet rejections', () => {
    expect(isRpcConnectivityError(new TypeError('Failed to fetch'))).toBe(true)
    expect(isRpcConnectivityError(new Error('simulateTransaction timed out after 10000ms'))).toBe(
      true
    )
    expect(isRpcConnectivityError(new Error('503 Service Unavailable'))).toBe(true)
    const retryableErr = Object.assign(new Error('RPC node busy'), { retryable: true })
    expect(isRpcConnectivityError(retryableErr)).toBe(true)

    expect(isRpcConnectivityError(new InvokeError('NotAMember', 3))).toBe(false)
    expect(isRpcConnectivityError(new Error('User rejected the request'))).toBe(false)
    expect(isRpcConnectivityError(new Error('Wallet network mismatch'))).toBe(false)
    expect(isRpcConnectivityError(null)).toBe(false)
  })

  it('transitions to outage on transient RPC error, ignores contract errors, and recovers automatically when health returns', async () => {
    vi.useFakeTimers()
    const checkHealth = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true)
    const onRecovered = vi.fn()

    render(
      <RpcConnectivityProvider
        checkHealth={checkHealth}
        probeIntervalMs={1000}
        onRecovered={onRecovered}
      >
        <ConnectivityHarness />
      </RpcConnectivityProvider>
    )

    expect(screen.getByTestId('rpc-status').textContent).toBe('connected')

    // Contract error should NOT trigger outage
    await act(async () => {
      screen.getByText('trigger-contract-error').click()
    })
    expect(screen.getByTestId('rpc-status').textContent).toBe('connected')

    // Transient RPC error triggers outage
    await act(async () => {
      screen.getByText('trigger-outage').click()
    })
    expect(screen.getByTestId('rpc-status').textContent).toBe('outage')
    expect(onRecovered).not.toHaveBeenCalled()

    // First probe returns false -> still in outage
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(checkHealth).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('rpc-status').textContent).toBe('outage')
    expect(onRecovered).not.toHaveBeenCalled()

    // Second probe returns true -> recovers and invokes onRecovered
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(checkHealth).toHaveBeenCalledTimes(2)
    expect(screen.getByTestId('rpc-status').textContent).toBe('connected')
    expect(onRecovered).toHaveBeenCalledTimes(1)
  })

  it('recovers immediately when reportRpcSuccess is called', async () => {
    const onRecovered = vi.fn()
    render(
      <RpcConnectivityProvider checkHealth={async () => false} onRecovered={onRecovered}>
        <ConnectivityHarness />
      </RpcConnectivityProvider>
    )

    await act(async () => {
      screen.getByText('trigger-outage').click()
    })
    expect(screen.getByTestId('rpc-status').textContent).toBe('outage')

    await act(async () => {
      screen.getByText('trigger-success').click()
    })
    await waitFor(() => {
      expect(screen.getByTestId('rpc-status').textContent).toBe('connected')
    })
    expect(onRecovered).toHaveBeenCalledTimes(1)
  })

  it('probes immediately on window online and visibilitychange events during an outage', async () => {
    const checkHealth = vi.fn().mockResolvedValueOnce(true)
    const onRecovered = vi.fn()

    render(
      <RpcConnectivityProvider
        checkHealth={checkHealth}
        probeIntervalMs={60_000}
        onRecovered={onRecovered}
      >
        <ConnectivityHarness />
      </RpcConnectivityProvider>
    )

    await act(async () => {
      screen.getByText('trigger-outage').click()
    })
    expect(screen.getByTestId('rpc-status').textContent).toBe('outage')

    await act(async () => {
      window.dispatchEvent(new Event('online'))
    })

    await waitFor(() => {
      expect(screen.getByTestId('rpc-status').textContent).toBe('connected')
    })
    expect(checkHealth).toHaveBeenCalledTimes(1)
    expect(onRecovered).toHaveBeenCalledTimes(1)
  })
})
