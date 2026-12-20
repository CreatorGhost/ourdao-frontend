// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { LoanRequestForm } from '@/components/LoanRequestForm'

vi.mock('@/components/AssetSelector', () => ({
  AssetSelector: ({
    value,
    onChange,
    disabled,
  }: {
    value: string | null
    onChange: (tokenId: string) => void
    disabled?: boolean
  }) => (
    <button type="button" disabled={disabled} onClick={() => onChange('TOKEN_A')}>
      {value ?? 'pick asset'}
    </button>
  ),
}))

vi.mock('@/hooks/useAssetBalance', () => ({
  useAssetBalance: () => ({
    hasSufficientBalance: () => true,
    format: (value: unknown) => String(value),
  }),
}))

function fillValidForm() {
  fireEvent.click(screen.getByRole('button', { name: /pick asset/i }))
  fireEvent.change(screen.getByPlaceholderText('Enter amount'), {
    target: { value: '10' },
  })
}

describe('LoanRequestForm error summary focus (#871)', () => {
  it('moves focus to the error summary when validation fails', () => {
    const onSubmit = vi.fn()
    render(<LoanRequestForm onSubmit={onSubmit} />)
    fireEvent.click(screen.getByRole('button', { name: /pick asset/i }))

    fireEvent.click(screen.getByRole('button', { name: /create loan request/i }))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid amount')
    expect(document.activeElement).toBe(screen.getByRole('alert'))
  })
})

describe('LoanRequestForm double-submit guard (#869, #877)', () => {
  it('calls onSubmit once when submit is triggered twice while the first is pending', () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => {}))
    render(<LoanRequestForm onSubmit={onSubmit} />)
    fillValidForm()

    const submit = screen.getByRole('button', { name: /create loan request/i })
    fireEvent.click(submit)
    fireEvent.click(submit)

    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('disables the submit control while isSubmitting is true', () => {
    render(<LoanRequestForm onSubmit={vi.fn()} isSubmitting />)
    fireEvent.click(screen.getByRole('button', { name: /pick asset/i }))

    expect(
      screen.getByRole('button', { name: /creating loan request/i })
    ).toBeDisabled()
  })

  it('accepts a new submit after the previous one settles', async () => {
    const onSubmit = vi.fn(() => Promise.resolve())
    render(<LoanRequestForm onSubmit={onSubmit} />)
    fillValidForm()

    const submit = screen.getByRole('button', { name: /create loan request/i })
    fireEvent.click(submit)
    await act(async () => {
      await Promise.resolve()
    })
    fireEvent.click(submit)

    expect(onSubmit).toHaveBeenCalledTimes(2)
  })
})
