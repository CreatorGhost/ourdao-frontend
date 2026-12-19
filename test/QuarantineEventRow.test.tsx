// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { QuarantineEventRow, getQuarantineSeverity } from '@/components/QuarantineEventRow'
import type { BackendFailedEvent } from '@/lib/backend'

const baseEvent: BackendFailedEvent = {
  id: 42,
  ledger: 1001,
  symbol: 'loan_req',
  error: 'deterministic handler failure',
  retry_count: 5,
  created_at: '2026-01-01T00:00:00Z',
}

describe('QuarantineEventRow (#705)', () => {
  it('derives severity from retry_count', () => {
    expect(getQuarantineSeverity({ ...baseEvent, retry_count: 0 })).toBe('low')
    expect(getQuarantineSeverity({ ...baseEvent, retry_count: 2 })).toBe('medium')
    expect(getQuarantineSeverity({ ...baseEvent, retry_count: 5 })).toBe('high')
  })

  it('renders event metadata, severity badge, and still-failing status', () => {
    render(
      <QuarantineEventRow
        event={baseEvent}
        selected={true}
        isBusy={false}
        stillFailing={true}
        onToggleSelect={vi.fn()}
        onReEvaluate={vi.fn()}
      />
    )

    expect(screen.getByText('loan_req')).toBeInTheDocument()
    expect(screen.getByText('high')).toBeInTheDocument()
    expect(screen.getByText('Ledger #1001')).toBeInTheDocument()
    expect(screen.getByText('Retries: 5')).toBeInTheDocument()
    expect(screen.getByText('Still failing')).toBeInTheDocument()
    expect(screen.getByText('deterministic handler failure')).toBeInTheDocument()
    expect(screen.getByLabelText('Select event 42')).toBeChecked()
  })

  it('invokes selection and re-evaluation callbacks and disables action when busy', () => {
    const onToggleSelect = vi.fn()
    const onReEvaluate = vi.fn()

    const { rerender } = render(
      <QuarantineEventRow
        event={baseEvent}
        selected={false}
        isBusy={false}
        onToggleSelect={onToggleSelect}
        onReEvaluate={onReEvaluate}
      />
    )

    fireEvent.click(screen.getByLabelText('Select event 42'))
    expect(onToggleSelect).toHaveBeenCalledWith(42)

    const reEvalBtn = screen.getByRole('button', { name: 'Re-evaluate event 42' })
    fireEvent.click(reEvalBtn)
    expect(onReEvaluate).toHaveBeenCalledWith(42)

    rerender(
      <QuarantineEventRow
        event={baseEvent}
        selected={false}
        isBusy={true}
        onToggleSelect={onToggleSelect}
        onReEvaluate={onReEvaluate}
      />
    )
    expect(screen.getByRole('button', { name: 'Re-evaluate event 42' })).toBeDisabled()
  })
})
