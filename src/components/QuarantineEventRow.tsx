'use client'

import type { BackendFailedEvent } from '@/lib/backend'
import { formatDate } from '@/lib/utils'

export type QuarantineSeverity = 'all' | 'high' | 'medium' | 'low'

/** Derives display severity from retry count so high-churn failures stand out. */
export function getQuarantineSeverity(
  ev: BackendFailedEvent
): Exclude<QuarantineSeverity, 'all'> {
  const retries = ev.retry_count ?? 0
  if (retries >= 5) return 'high'
  if (retries >= 2) return 'medium'
  return 'low'
}

export interface QuarantineEventRowProps {
  event: BackendFailedEvent
  selected: boolean
  isBusy: boolean
  stillFailing?: boolean
  onToggleSelect: (id: number) => void
  onReEvaluate: (id: number | string) => void
}

const SEVERITY_BADGE_CLASSES: Record<Exclude<QuarantineSeverity, 'all'>, string> = {
  high: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  medium: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  low: 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
}

/** Single quarantined/failed indexer event row with selection, severity badge,
 *  and re-evaluate action (#705). */
export function QuarantineEventRow({
  event,
  selected,
  isBusy,
  stillFailing = false,
  onToggleSelect,
  onReEvaluate,
}: QuarantineEventRowProps) {
  const numericId = Number(event.id)
  const canSelect = Number.isInteger(numericId) && numericId > 0
  const severity = getQuarantineSeverity(event)

  return (
    <div className="flex flex-col gap-2 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-3">
          {canSelect && (
            <input
              type="checkbox"
              aria-label={`Select event ${event.id}`}
              checked={selected}
              onChange={() => onToggleSelect(numericId)}
            />
          )}
          <span className="rounded bg-red-100 px-2 py-1 font-mono text-xs text-red-700 dark:bg-red-900/30 dark:text-red-300">
            {event.symbol}
          </span>
          <span
            className={`rounded px-2 py-0.5 text-xs font-medium capitalize ${SEVERITY_BADGE_CLASSES[severity]}`}
          >
            {severity}
          </span>
          <span className="text-foreground text-sm font-medium">Ledger #{event.ledger}</span>
          {event.retry_count !== undefined && (
            <span className="text-muted-foreground text-xs">Retries: {event.retry_count}</span>
          )}
          {stillFailing && (
            <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
              Still failing
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground text-xs">{formatDate(event.created_at)}</span>
          <button
            type="button"
            disabled={isBusy}
            aria-label={`Re-evaluate event ${event.id}`}
            onClick={() => onReEvaluate(event.id)}
            className="rounded border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80 disabled:opacity-50"
          >
            Re-evaluate
          </button>
        </div>
      </div>
      <div className="mt-1 rounded bg-red-50 p-2 font-mono text-xs text-red-600 dark:bg-red-950/20 dark:text-red-400">
        {event.error}
      </div>
    </div>
  )
}
