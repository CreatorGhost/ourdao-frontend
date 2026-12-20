// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import React from 'react'
import { VirtualizedList } from '@/components/ui/virtualized-list'

describe('VirtualizedList component (#244)', () => {
  it('renders all items directly when list length is at or below threshold', () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `Proposal #${i + 1}` }))

    render(
      <VirtualizedList
        items={items}
        threshold={50}
        keyExtractor={(item) => item.id}
        renderItem={(item) => <div>{item.name}</div>}
        listAriaLabel="Proposals"
      />
    )

    const listElement = screen.getByRole('list', { name: 'Proposals' })
    expect(listElement).toHaveAttribute('data-virtualized', 'false')

    const listItems = screen.getAllByRole('listitem')
    expect(listItems).toHaveLength(20)
    expect(listItems[0]).toHaveAttribute('aria-setsize', '20')
    expect(listItems[0]).toHaveAttribute('aria-posinset', '1')
    expect(listItems[19]).toHaveAttribute('aria-posinset', '20')
  })

  it('bounds DOM nodes when list length exceeds threshold (e.g. 200 rows ceiling)', () => {
    const items = Array.from({ length: 200 }, (_, i) => ({ id: i + 1, name: `Row #${i + 1}` }))

    render(
      <VirtualizedList
        items={items}
        threshold={50}
        itemHeight={100}
        overscan={5}
        keyExtractor={(item) => item.id}
        renderItem={(item) => <div>{item.name}</div>}
        listAriaLabel="Large Dataset"
      />
    )

    const listElement = screen.getByRole('list', { name: 'Large Dataset' })
    expect(listElement).toHaveAttribute('data-virtualized', 'true')

    const listItems = screen.getAllByRole('listitem')
    // DOM nodes are bounded to window + overscan rather than 200
    expect(listItems.length).toBeLessThan(50)
    expect(listItems.length).toBeGreaterThan(0)

    // Screen reader attributes reflect total dataset size
    expect(listItems[0]).toHaveAttribute('aria-setsize', '200')
    expect(listItems[0]).toHaveAttribute('aria-posinset')
  })

  it('preserves keyboard access and ARIA semantics', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, title: `Item ${i + 1}` }))

    render(
      <VirtualizedList
        items={items}
        threshold={30}
        keyExtractor={(item) => item.id}
        renderItem={(item) => <button type="button">{item.title}</button>}
        listAriaLabel="Accessible List"
      />
    )

    const listElement = screen.getByRole('list', { name: 'Accessible List' })
    expect(listElement).toHaveAttribute('tabIndex', '0')

    const firstButton = screen.getByRole('button', { name: 'Item 1' })
    expect(firstButton).toBeInTheDocument()
  })
})

// #772: row heights are measured once per row (keyed by item key) and only
// re-measured when a row's size actually changes — never because the parent
// re-rendered for an unrelated reason such as a background polling query.
describe('VirtualizedList row measurement (#772)', () => {
  type Callback = (entries: ResizeObserverEntry[]) => void
  let observers: MockResizeObserver[] = []

  class MockResizeObserver {
    callback: Callback
    observed = new Set<Element>()
    observeCalls = 0
    constructor(callback: Callback) {
      this.callback = callback
      observers.push(this)
    }
    observe(el: Element) {
      this.observeCalls++
      this.observed.add(el)
    }
    unobserve(el: Element) {
      this.observed.delete(el)
    }
    disconnect() {
      this.observed.clear()
    }
    /** Simulate the browser reporting a rendered size for `el`. */
    resize(el: Element, blockSize: number) {
      act(() => {
        this.callback([
          {
            target: el,
            borderBoxSize: [{ blockSize, inlineSize: 0 }],
          } as unknown as ResizeObserverEntry,
        ])
      })
    }
  }

  const rowObserver = () => {
    const found = observers.find((o) =>
      [...o.observed].some((el) => el.getAttribute('role') === 'listitem')
    )
    if (!found) throw new Error('no ResizeObserver is observing list rows')
    return found
  }

  const spacers = (list: HTMLElement) => {
    const hidden = list.querySelectorAll<HTMLElement>(':scope > [aria-hidden="true"]')
    return { top: hidden[0].style.height, bottom: hidden[1].style.height }
  }

  const items = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, name: `Member ${i + 1}` }))

  function List({ data, tick }: { data: typeof items; tick: number }) {
    return (
      <VirtualizedList
        items={data}
        threshold={50}
        itemHeight={100}
        overscan={0}
        // Inline callbacks on purpose: real call sites recreate these on
        // every render, which is exactly the re-render pressure under test.
        keyExtractor={(item) => item.id}
        renderItem={(item) => (
          <div>
            {item.name} · {tick}
          </div>
        )}
        listAriaLabel="Members"
      />
    )
  }

  beforeEach(() => {
    observers = []
    vi.stubGlobal('ResizeObserver', MockResizeObserver)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('observes each visible row once and does not re-measure on unrelated re-renders', () => {
    const { rerender } = render(<List data={items} tick={0} />)
    const observer = rowObserver()
    const rowCount = screen.getAllByRole('listitem').length
    expect(observer.observeCalls).toBe(rowCount)

    // A polling query re-rendering the parent several times.
    for (let tick = 1; tick <= 5; tick++) rerender(<List data={items} tick={tick} />)

    expect(screen.getAllByRole('listitem')).toHaveLength(rowCount)
    expect(observer.observeCalls).toBe(rowCount)
  })

  it('uses measured row heights, keyed by item, for the scroll spacers', () => {
    render(<List data={items} tick={0} />)
    const list = screen.getByRole('list', { name: 'Members' })
    const observer = rowObserver()
    // jsdom has no layout, so the container reports the 600px fallback and
    // rows 1–6 (0..600 at the 100px estimate) render.
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(spacers(list).bottom).toBe(`${(100 - 6) * 100}px`)

    const firstRow = screen.getAllByRole('listitem')[0]
    observer.resize(firstRow, 40)

    // Row 1 now takes 40px instead of the 100px estimate, so 40 + 5×100 = 540
    // leaves room for a 7th row in the 600px viewport.
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    expect(spacers(list).bottom).toBe(`${(100 - 7) * 100}px`)
  })

  it("updates a row's height when that item's own content changes size", () => {
    render(<List data={items} tick={0} />)
    const list = screen.getByRole('list', { name: 'Members' })
    const observer = rowObserver()
    const row = screen.getAllByRole('listitem')[0]

    observer.resize(row, 40)
    const before = spacers(list).bottom
    observer.resize(row, 300) // content grew (e.g. a longer name wrapped)

    expect(spacers(list).bottom).not.toBe(before)
    // 300 + 3×100 = 600 fills the viewport: rows 1–4 render.
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    expect(spacers(list).bottom).toBe(`${(100 - 4) * 100}px`)
  })

  it('keeps a measured height for a row that scrolls out and back in', () => {
    const { rerender } = render(<List data={items} tick={0} />)
    const list = screen.getByRole('list', { name: 'Members' })
    const observer = rowObserver()
    observer.resize(screen.getAllByRole('listitem')[0], 40)
    const measured = spacers(list).bottom

    // Reordering moves item 1 out of the window; restoring brings it back
    // without the old measurement being lost.
    rerender(<List data={[...items].reverse()} tick={1} />)
    rerender(<List data={items} tick={2} />)
    expect(spacers(list).bottom).toBe(measured)
  })
})
