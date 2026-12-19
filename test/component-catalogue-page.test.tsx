// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ComponentCataloguePage from '@/app/dev/components/page.dev'
import { useWallet } from '@/lib/wallet'

vi.mock('@/lib/wallet', () => ({ useWallet: vi.fn() }))

describe('development catalogue page', () => {
  it('renders the same static sample rows across wallet account changes (#866)', () => {
    const wallet = vi.mocked(useWallet)
    const getRows = () =>
      screen.getAllByRole('list', { name: 'Below threshold' }).map((list) =>
        within(list)
          .getAllByRole('listitem')
          .map((row) => row.textContent)
      )

    wallet.mockReturnValue({ address: 'GALICE' } as ReturnType<typeof useWallet>)
    const { rerender } = render(<ComponentCataloguePage />)
    const originalRows = getRows()
    expect(originalRows).toEqual([
      ['Row 1', 'Row 2', 'Row 3'],
      ['Row 1', 'Row 2', 'Row 3'],
    ])

    wallet.mockReturnValue({ address: 'GBOB' } as ReturnType<typeof useWallet>)
    rerender(<ComponentCataloguePage />)
    expect(getRows()).toEqual(originalRows)
    expect(wallet).not.toHaveBeenCalled()
  })
})
