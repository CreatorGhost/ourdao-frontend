'use client'

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react'

export interface VirtualizedListProps<T> {
  items: T[]
  renderItem: (item: T, index: number) => React.ReactNode
  keyExtractor: (item: T, index: number) => string | number
  /** Item count above which virtualization / windowing engages. Default: 50 */
  threshold?: number
  /**
   * Estimated height of a single item row in pixels, used until a row has been
   * measured. Default: 120
   */
  itemHeight?: number
  /** Number of items to render above and below visible window. Default: 5 */
  overscan?: number
  /** Container max height in px or string. Default: 600 */
  maxHeight?: number | string
  className?: string
  listAriaLabel?: string
  role?: string
}

/** Index of the row containing vertical position `y` (binary search over offsets). */
function rowAtOffset(offsets: number[], y: number): number {
  const count = offsets.length - 1
  if (count <= 0) return 0
  let lo = 0
  let hi = count - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (offsets[mid] <= y) lo = mid
    else hi = mid - 1
  }
  return lo
}

export function VirtualizedList<T>({
  items,
  renderItem,
  keyExtractor,
  threshold = 50,
  itemHeight = 120,
  overscan = 5,
  maxHeight,
  className = '',
  listAriaLabel,
  role = 'list',
}: VirtualizedListProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [containerHeight, setContainerHeight] = useState(600)
  // Measured row heights, keyed by item key (#772). Rows are measured only by
  // the ResizeObserver below, which fires when a row is first observed and
  // when its rendered size actually changes — never because the parent
  // re-rendered (e.g. a background polling query). Rows not yet measured fall
  // back to the `itemHeight` estimate.
  const [measuredHeights, setMeasuredHeights] = useState<ReadonlyMap<string, number>>(
    () => new Map()
  )
  const rowObserverRef = useRef<ResizeObserver | null>(null)
  const mountedRowsRef = useRef(new Set<HTMLElement>())

  const isVirtualized = items.length > threshold

  const handleRowResize = useCallback((entries: ResizeObserverEntry[]) => {
    const updates: Array<[string, number]> = []
    for (const entry of entries) {
      const row = entry.target as HTMLElement
      const key = row.dataset.key
      if (key === undefined) continue
      const borderBox = entry.borderBoxSize?.[0]?.blockSize
      const height = borderBox ?? row.getBoundingClientRect().height
      // Include vertical margins (e.g. a `space-y-*` gap on the list) so the
      // spacer math matches the space each row really takes up.
      const style = getComputedStyle(row)
      const outer =
        height + (parseFloat(style.marginTop) || 0) + (parseFloat(style.marginBottom) || 0)
      updates.push([key, outer])
    }
    if (updates.length === 0) return
    setMeasuredHeights((prev) => {
      let next: Map<string, number> | null = null
      for (const [key, height] of updates) {
        if (prev.get(key) === height) continue
        next ??= new Map(prev)
        next.set(key, height)
      }
      return next ?? prev
    })
  }, [])

  const getRowObserver = useCallback(() => {
    if (rowObserverRef.current) return rowObserverRef.current
    if (typeof ResizeObserver === 'undefined') return null
    rowObserverRef.current = new ResizeObserver(handleRowResize)
    return rowObserverRef.current
  }, [handleRowResize])

  // Stable ref callback: an inline ref would be detached and re-attached on
  // every render, re-observing (and so re-measuring) every visible row.
  const observeRow = useCallback(
    (row: HTMLDivElement | null) => {
      if (!row) return
      mountedRowsRef.current.add(row)
      getRowObserver()?.observe(row)
      return () => {
        mountedRowsRef.current.delete(row)
        rowObserverRef.current?.unobserve(row)
      }
    },
    [getRowObserver]
  )

  useEffect(() => {
    // Row refs attach before effects run, so normally the observer already
    // exists here. If a previous cleanup (e.g. StrictMode's double effect)
    // disconnected it while rows stayed mounted, re-attach them.
    if (!rowObserverRef.current) {
      const observer = getRowObserver()
      mountedRowsRef.current.forEach((row) => observer?.observe(row))
    }
    return () => {
      rowObserverRef.current?.disconnect()
      rowObserverRef.current = null
    }
  }, [getRowObserver])

  const handleScroll = useCallback(() => {
    if (containerRef.current) {
      setScrollTop(containerRef.current.scrollTop)
    }
  }, [])

  useEffect(() => {
    if (!isVirtualized) return
    const container = containerRef.current
    if (!container) return

    const updateHeight = () => {
      if (container) {
        setContainerHeight(container.clientHeight || 600)
      }
    }

    updateHeight()
    container.addEventListener('scroll', handleScroll, { passive: true })

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateHeight) : null

    if (resizeObserver) {
      resizeObserver.observe(container)
    }

    return () => {
      container.removeEventListener('scroll', handleScroll)
      resizeObserver?.disconnect()
    }
  }, [isVirtualized, handleScroll])

  // offsets[i] is the top of row i; offsets[items.length] is the total height.
  const offsets = useMemo(() => {
    if (!isVirtualized) return null
    const result = new Array<number>(items.length + 1)
    result[0] = 0
    for (let i = 0; i < items.length; i++) {
      const height = measuredHeights.get(String(keyExtractor(items[i], i))) ?? itemHeight
      result[i + 1] = result[i] + height
    }
    return result
  }, [isVirtualized, items, keyExtractor, measuredHeights, itemHeight])

  const { startIndex, endIndex, topPadding, bottomPadding } = useMemo(() => {
    if (!offsets) {
      return { startIndex: 0, endIndex: items.length, topPadding: 0, bottomPadding: 0 }
    }

    const firstVisible = rowAtOffset(offsets, scrollTop)
    // -1: a row that starts exactly at the bottom edge isn't visible.
    const lastVisible = rowAtOffset(offsets, scrollTop + containerHeight - 1)
    const start = Math.max(0, firstVisible - overscan)
    const end = Math.min(items.length, lastVisible + 1 + overscan)

    return {
      startIndex: start,
      endIndex: end,
      topPadding: offsets[start],
      bottomPadding: Math.max(0, offsets[items.length] - offsets[end]),
    }
  }, [offsets, items.length, scrollTop, overscan, containerHeight])

  // Below threshold: render clean DOM list directly without windowing container
  if (!isVirtualized) {
    return (
      <div role={role} aria-label={listAriaLabel} className={className} data-virtualized="false">
        {items.map((item, idx) => (
          <div
            key={keyExtractor(item, idx)}
            role="listitem"
            aria-setsize={items.length}
            aria-posinset={idx + 1}
          >
            {renderItem(item, idx)}
          </div>
        ))}
      </div>
    )
  }

  const visibleItems = items.slice(startIndex, endIndex)

  return (
    <div
      ref={containerRef}
      role={role}
      aria-label={listAriaLabel}
      className={`overflow-y-auto ${className}`}
      style={maxHeight ? { maxHeight } : undefined}
      data-virtualized="true"
      tabIndex={0}
    >
      <div style={{ height: topPadding, pointerEvents: 'none' }} aria-hidden="true" />
      {visibleItems.map((item, localIdx) => {
        const globalIdx = startIndex + localIdx
        const key = keyExtractor(item, globalIdx)
        return (
          <div
            key={key}
            ref={observeRow}
            role="listitem"
            aria-setsize={items.length}
            aria-posinset={globalIdx + 1}
            data-index={globalIdx}
            data-key={String(key)}
          >
            {renderItem(item, globalIdx)}
          </div>
        )
      })}
      <div style={{ height: bottomPadding, pointerEvents: 'none' }} aria-hidden="true" />
    </div>
  )
}
