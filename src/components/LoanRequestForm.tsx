'use client'

import { useEffect, useRef, useState } from 'react'
import { AssetSelector } from './AssetSelector'
import { FormErrorSummary } from './FormErrorSummary'
import { useAssetBalance } from '@/hooks/useAssetBalance'
import type { FieldError } from '@/lib/form-validation'

export interface LoanRequestFormData {
  assetId: string
  amount: string
  duration: number
  interestRate: number
}

interface LoanRequestFormProps {
  onSubmit: (data: LoanRequestFormData) => Promise<void>
  isSubmitting?: boolean
  error?: string
}

export function LoanRequestForm({
  onSubmit,
  isSubmitting = false,
  error,
}: LoanRequestFormProps) {
  const [selectedAsset, setSelectedAsset] = useState<string | null>(null)
  const [amount, setAmount] = useState('')
  const [duration, setDuration] = useState(30)
  const [interestRate, setInterestRate] = useState(5)
  const [formError, setFormError] = useState<string | null>(null)
  const [validationErrors, setValidationErrors] = useState<FieldError[]>([])
  // Set synchronously so a second submit fired before React re-renders is ignored.
  const inFlight = useRef(false)
  const errorSummaryRef = useRef<HTMLDivElement>(null)

  const { hasSufficientBalance, format } = useAssetBalance(selectedAsset)

  // Move focus to the error summary whenever validation fails, so keyboard
  // and screen reader users land on the reason instead of the submit control.
  useEffect(() => {
    if (validationErrors.length > 0) {
      errorSummaryRef.current?.focus()
    }
  }, [validationErrors])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    setFormError(null)
    setValidationErrors([])

    try {
      if (!selectedAsset) {
        setValidationErrors([{ field: 'assetId', message: 'Please select an asset' }])
        return
      }

      if (!amount || parseFloat(amount) <= 0) {
        setValidationErrors([{ field: 'amount', message: 'Please enter a valid amount' }])
        return
      }

      if (!hasSufficientBalance(amount)) {
        setValidationErrors([
          { field: 'amount', message: 'Insufficient balance for this amount' },
        ])
        return
      }

      await onSubmit({
        assetId: selectedAsset,
        amount,
        duration,
        interestRate,
      })
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Failed to create loan request'
      )
    } finally {
      inFlight.current = false
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-md">
      <h2 className="text-xl font-semibold">Request Loan</h2>

      <FormErrorSummary ref={errorSummaryRef} errors={validationErrors} />

      {(formError || error) && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-red-700">
          {formError || error}
        </div>
      )}

      <div>
        <AssetSelector
          value={selectedAsset}
          onChange={setSelectedAsset}
          label="Loan Asset"
          disabled={isSubmitting}
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">Amount</label>
        <input
          type="number"
          step="0.000001"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          disabled={isSubmitting || !selectedAsset}
          placeholder="Enter amount"
          className="w-full px-4 py-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">Duration (days)</label>
        <input
          type="number"
          min="1"
          max="365"
          value={duration}
          onChange={(e) => setDuration(parseInt(e.target.value, 10))}
          disabled={isSubmitting}
          className="w-full px-4 py-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>

      <div>
        <label className="block text-sm font-medium mb-2">
          Interest Rate (%)
        </label>
        <input
          type="number"
          step="0.1"
          min="0"
          max="100"
          value={interestRate}
          onChange={(e) => setInterestRate(parseFloat(e.target.value))}
          disabled={isSubmitting}
          className="w-full px-4 py-2 border rounded-lg disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>

      <button
        type="submit"
        disabled={isSubmitting || !selectedAsset}
        className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700"
      >
        {isSubmitting ? 'Creating Loan Request...' : 'Create Loan Request'}
      </button>
    </form>
  )
}
