// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { useNow, getSnapshot, DEFAULT_NOW_INTERVAL_MS } from '@/hooks/useNow'

function Probe() {
  const now = useNow()
  return <div>{now === null ? 'unknown' : 'ready'}</div>
}

describe('useNow', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders without throwing', () => {
    expect(() => render(<Probe />)).not.toThrow()
    expect(screen.getByText(/unknown|ready/)).toBeTruthy()
  })

  // This is the actual invariant that broke: getSnapshot originally called
  // Date.now() directly, so its return value tracked the real clock on
  // every call. useSyncExternalStore requires getSnapshot to stay stable
  // between calls until the store itself notifies a change (here, the 30s
  // interval tick) — violating that made React see an always-"changed"
  // snapshot and re-render forever chasing it in a real browser (React
  // error #185, Maximum update depth exceeded).
  //
  // Two immediate calls to Date.now() often land in the same millisecond
  // anyway, so asserting on that directly would be flaky. Fake timers make
  // it deterministic: advance the clock without firing the interval, and
  // getSnapshot must still return the same value both times.
  it('getSnapshot does not change just because time passed — only the interval tick updates it', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000)
    const a = getSnapshot()
    vi.setSystemTime(50_000) // 49s later, well past a real Date.now() call would differ, but the 30s interval hasn't been advanced/fired
    const b = getSnapshot()
    expect(a).toBe(b)
  })
})

// #773: minute-precision consumers must not be re-rendered by a faster clock.
describe('useNow tick interval (#773)', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  let renders: Record<string, number> = {}
  const resetRenders = () => {
    renders = {}
  }
  const countRender = (id: string) => {
    renders[id] = (renders[id] ?? 0) + 1
  }

  function Counter({ id, intervalMs }: { id: string; intervalMs?: number }) {
    const now = useNow(intervalMs)
    countRender(id)
    return <div data-testid={id}>{now}</div>
  }

  it('defaults to minute precision', () => {
    expect(DEFAULT_NOW_INTERVAL_MS).toBe(60_000)
  })

  it('does not re-render default (minute) consumers every second', () => {
    vi.useFakeTimers()
    resetRenders()
    render(
      <>
        <Counter id="a" />
        <Counter id="b" />
      </>
    )
    const afterMount = { ...renders }

    for (let i = 0; i < 59; i++) {
      act(() => {
        vi.advanceTimersByTime(1_000)
      })
    }
    expect(renders).toEqual(afterMount)

    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(renders.a).toBe(afterMount.a + 1)
    expect(renders.b).toBe(afterMount.b + 1)
  })

  it("a second-precision consumer's ticks don't re-render minute consumers", () => {
    vi.useFakeTimers()
    resetRenders()
    render(
      <>
        <Counter id="minute" />
        <Counter id="second" intervalMs={1_000} />
      </>
    )
    const afterMount = { ...renders }

    // One act() per second: act batches every update inside it into a single
    // render, which would hide per-tick re-renders.
    for (let i = 0; i < 10; i++) {
      act(() => {
        vi.advanceTimersByTime(1_000)
      })
    }
    expect(renders.second).toBe(afterMount.second + 10)
    expect(renders.minute).toBe(afterMount.minute)
    // Each consumer reads its own interval's clock value.
    expect(Number(screen.getByTestId('second').textContent)).toBeGreaterThan(
      Number(screen.getByTestId('minute').textContent)
    )
  })

  it('shares one timer per interval and stops it when the last consumer unmounts', () => {
    vi.useFakeTimers()
    resetRenders()
    const { unmount } = render(
      <>
        <Counter id="m1" />
        <Counter id="m2" />
        <Counter id="m3" />
        <Counter id="s1" intervalMs={1_000} />
      </>
    )
    expect(vi.getTimerCount()).toBe(2)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('gives a consumer mounted after an idle gap the current time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(1_000_000)
    resetRenders()
    const first = render(<Counter id="early" />)
    first.unmount()

    vi.setSystemTime(1_000_000 + 5 * 60 * 60 * 1000) // 5h later, no ticks fired
    render(<Counter id="late" />)
    expect(Number(screen.getByTestId('late').textContent)).toBe(1_000_000 + 5 * 60 * 60 * 1000)
  })
})
