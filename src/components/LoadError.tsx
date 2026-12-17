'use client'

import { useState } from 'react'
import { Check, Copy, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface LoadErrorProps {
  /** What failed to load, e.g. "loan proposals". */
  what: string
  /** Optional client-generated request id for backend log correlation (#804). */
  requestId?: string
  onRetry?: () => void
  className?: string
}

/**
 * The "failed to load" counterpart to an empty state. A list that failed to
 * fetch must never render as "nothing here" — the member cannot tell an empty
 * DAO from an unreachable RPC or indexer. `role="alert"` announces it
 * assertively, since a failure should interrupt.
 */
export function LoadError({ what, requestId, onRetry, className }: LoadErrorProps) {
  const [copied, setCopied] = useState(false)

  const copyRequestId = async () => {
    if (!requestId) return
    try {
      await navigator.clipboard?.writeText(requestId)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  }

  return (
    <div
      role="alert"
      data-testid="load-error"
      className={`border-destructive/40 bg-destructive/10 flex flex-col items-center gap-3 rounded-lg border p-6 text-center ${className ?? ''}`}
    >
      <TriangleAlert className="text-destructive h-6 w-6" aria-hidden="true" />
      <p className="text-foreground text-sm font-medium">Couldn&apos;t load {what}.</p>
      <p className="text-muted-foreground text-xs">
        This is a loading problem, not an empty list. Check your connection and try again.
      </p>
      {requestId && (
        <div className="bg-muted/60 border-border text-muted-foreground inline-flex items-center gap-2 rounded border px-2.5 py-1 font-mono text-xs">
          <span>Request ID: {requestId}</span>
          <button
            type="button"
            onClick={() => void copyRequestId()}
            aria-label="Copy request ID"
            className="text-foreground hover:text-primary inline-flex items-center gap-1"
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      )}
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}
