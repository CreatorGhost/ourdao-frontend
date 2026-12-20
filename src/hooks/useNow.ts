'use client'

import { useCallback, useSyncExternalStore } from 'react'

/**
 * Default tick for useNow(). Every current consumer renders at minute
 * precision or coarser ("3m left", "2 days left", "is the window closed?"),
 * so ticking faster only re-renders them for text that can't have changed.
 * A caller that genuinely shows seconds opts in with `useNow(1_000)`.
 */
export const DEFAULT_NOW_INTERVAL_MS = 60_000

// One clock per tick interval, shared by every consumer of that interval.
// Keeping the cached value per interval (rather than one global value) is what
// stops a second-precision consumer's ticks from changing the snapshot that
// minute-precision consumers read — which would re-render them every second.
//
// useSyncExternalStore requires getSnapshot to return a value that's stable
// between calls until the store actually changes — calling it repeatedly
// without an intervening notify must return the *same* reference/value.
// Date.now() breaks that contract (it returns something new on essentially
// every call), which made React see a "changed" snapshot on every render
// and re-render forever chasing it (React error #185, Maximum update depth
// exceeded). Caching the value and only refreshing it on the interval tick
// (right before notifying subscribers) fixes that.
interface Clock {
  now: number
  listeners: Set<() => void>
  timer: ReturnType<typeof setInterval> | null
}

const clocks = new Map<number, Clock>()

function normalizeInterval(intervalMs: number): number {
  return Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : DEFAULT_NOW_INTERVAL_MS
}

function getClock(intervalMs: number): Clock {
  let clock = clocks.get(intervalMs)
  if (!clock) {
    clock = { now: Date.now(), listeners: new Set(), timer: null }
    clocks.set(intervalMs, clock)
  }
  return clock
}

function subscribe(intervalMs: number, callback: () => void) {
  const clock = getClock(intervalMs)

  if (clock.listeners.size === 0) {
    // First subscriber after an idle gap: refresh before starting the interval
    // so it gets the current time immediately, not a stale value that could
    // be hours old (#483). While the clock is running its value is never more
    // than one interval old, so later subscribers don't need a refresh — and
    // not refreshing means a new consumer mounting doesn't re-render the
    // existing ones.
    clock.now = Date.now()
    clock.timer = setInterval(() => {
      clock.now = Date.now()
      clock.listeners.forEach((listener) => listener())
    }, intervalMs)
  }
  clock.listeners.add(callback)
  // Notify once immediately so the component gets the fresh value on mount.
  callback()

  return () => {
    clock.listeners.delete(callback)
    if (clock.listeners.size === 0 && clock.timer !== null) {
      clearInterval(clock.timer)
      clock.timer = null
    }
  }
}

// Exported for a direct contract test — see test/useNow.test.tsx. Rendering
// through React to provoke error #185 isn't reliable outside a real browser.
export function getSnapshot(intervalMs: number = DEFAULT_NOW_INTERVAL_MS) {
  return getClock(normalizeInterval(intervalMs)).now
}

function getServerSnapshot() {
  return null
}

/**
 * Wall-clock time in ms, refreshed every `intervalMs` (default 60s — see
 * DEFAULT_NOW_INTERVAL_MS). Consumers that share an interval share one timer,
 * and only re-render when *their* interval ticks. Reading Date.now() directly
 * during render is impure (react-hooks/purity) — useSyncExternalStore is the
 * sanctioned place to read live external state instead. Returns null on the
 * server/first paint; consumers should treat that as "unknown yet".
 */
export function useNow(intervalMs: number = DEFAULT_NOW_INTERVAL_MS): number | null {
  const interval = normalizeInterval(intervalMs)
  const subscribeToInterval = useCallback(
    (callback: () => void) => subscribe(interval, callback),
    [interval]
  )
  const getIntervalSnapshot = useCallback(() => getSnapshot(interval), [interval])
  return useSyncExternalStore(subscribeToInterval, getIntervalSnapshot, getServerSnapshot)
}
