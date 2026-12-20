'use client'

import { useProposalHistory, eventLabel } from '@/hooks/useDAO'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { CalendarIcon, ExternalLink } from 'lucide-react'
import { formatDate } from '@/lib/utils'
import { getTransactionUrl } from '@/lib/stellar'

interface ProposalTimelineProps {
  kind: 'loan' | 'treasury'
  id: number
  isPrivate?: boolean
  fallbackDates?: {
    created?: number | string
    votingStart?: number | string
    votingEnd?: number | string
    disbursed?: number | string
  }
}

import { useMemo } from 'react'
import { AddressLink } from '@/components/AddressLink'

/**
 * Milestone events get distinct markers so "quorum reached" and "vote passed"
 * no longer read as the same step (#740). Quorum-reached events (proposal
 * approved but awaiting funds) render amber; vote-passed events (approved and
 * disbursed/executed) render emerald. Everything else keeps the default dot.
 */
const MILESTONE_MARKERS: Record<string, { milestone: 'quorum' | 'passed'; markerClass: string }> = {
  loan_wait: { milestone: 'quorum', markerClass: 'bg-amber-100 dark:bg-amber-900/40' },
  tre_wait: { milestone: 'quorum', markerClass: 'bg-amber-100 dark:bg-amber-900/40' },
  loan_appr: { milestone: 'passed', markerClass: 'bg-emerald-100 dark:bg-emerald-900/40' },
  tre_exec: { milestone: 'passed', markerClass: 'bg-emerald-100 dark:bg-emerald-900/40' },
}

export function ProposalTimeline({
  kind,
  id,
  isPrivate = false,
  fallbackDates,
}: ProposalTimelineProps) {
  const { history: timeline, isLoading } = useProposalHistory(kind === 'loan' ? 'Loan' : 'Treasury', id)

  // useMemo must be called unconditionally (rules-of-hooks). It handles the
  // !timeline case itself, so it is safe to place before the isLoading guard.
  const votes = useMemo(() => {
    if (!timeline) return []
    return timeline
      .filter(
        (ev) => ev.symbol === 'loan_vote' || ev.symbol === 'tre_vote' || ev.symbol === 'committed'
      )
      .map((ev) => {
        let voter = ''
        let support: boolean | null = null
        let weight: number | undefined

        if (Array.isArray(ev.topics) && ev.topics.length >= 3) {
          voter = String(ev.topics[2] ?? '')
        }
        if (ev.data && typeof ev.data === 'object' && !Array.isArray(ev.data)) {
          const d = ev.data as Record<string, unknown>
          if (d.voter) voter = String(d.voter)
          if (typeof d.support === 'boolean') support = d.support
          if (typeof d.weight === 'number') weight = d.weight
        } else if (Array.isArray(ev.data)) {
          if (typeof ev.data[0] === 'boolean') support = ev.data[0]
          if (typeof ev.data[1] === 'number') weight = ev.data[1]
        } else if (typeof ev.data === 'boolean') {
          support = ev.data
        }

        if (ev.symbol === 'committed' || isPrivate) {
          support = null
        }

        return {
          voter: voter || 'Anonymous / Member',
          support,
          weight,
          ledger: ev.ledger,
          createdAt: ev.created_at,
          isCommitment: ev.symbol === 'committed' || isPrivate,
        }
      })
  }, [timeline, isPrivate])

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center text-lg">
            <CalendarIcon className="mr-2 h-5 w-5" />
            Proposal Timeline
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-sm">Loading timeline events...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center text-lg">
          <CalendarIcon className="mr-2 h-5 w-5" />
          Proposal Timeline
        </CardTitle>
        <CardDescription>Decoded on-chain event sequence</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {timeline && timeline.length > 0 ? (
          <div className="border-border relative ml-3 space-y-4 border-l pl-4">
            {timeline.map((ev, idx) => {
              const milestone = MILESTONE_MARKERS[ev.symbol]
              return (
                <div key={`${ev.symbol}-${ev.ledger}-${idx}`} className="relative">
                  <span
                    data-testid={milestone ? `timeline-marker-${milestone.milestone}` : undefined}
                    className={`absolute top-1 -left-[23px] flex h-4 w-4 items-center justify-center rounded-full ${
                      milestone?.markerClass ??
                      'bg-primary-100 text-primary-600 dark:bg-primary-900/30'
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        milestone?.milestone === 'quorum'
                          ? 'bg-amber-500 dark:bg-amber-400'
                          : milestone?.milestone === 'passed'
                            ? 'bg-emerald-500 dark:bg-emerald-400'
                            : 'bg-blue-600 dark:bg-blue-400'
                      }`}
                    />
                  </span>
                  <div className="flex flex-col">
                    <div className="flex items-center justify-between">
                      <span className="text-foreground text-sm font-medium">
                        {eventLabel(ev.symbol)}
                      </span>
                      <span className="text-muted-foreground text-xs">Ledger {ev.ledger}</span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {formatDate(ev.created_at)}
                    </span>
                    {(() => {
                      const txUrl = ev.tx_hash ? getTransactionUrl(ev.tx_hash) : null
                      return txUrl ? (
                        <a
                          href={txUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center text-xs text-blue-600 hover:underline dark:text-blue-400"
                        >
                          Tx {ev.tx_hash!.slice(0, 8)}... <ExternalLink className="ml-1 h-3 w-3" />
                        </a>
                      ) : null
                    })()}
                  </div>
                </div>
              )
            })}
          </div>
        ) : fallbackDates ? (
          <div className="space-y-3">
            {fallbackDates.created && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Created</span>
                <span className="font-medium">{formatDate(fallbackDates.created)}</span>
              </div>
            )}
            {fallbackDates.votingStart && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Voting Started</span>
                <span className="font-medium">{formatDate(fallbackDates.votingStart)}</span>
              </div>
            )}
            {fallbackDates.votingEnd && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Voting Ends</span>
                <span className="font-medium">{formatDate(fallbackDates.votingEnd)}</span>
              </div>
            )}
            {fallbackDates.disbursed && (
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Disbursed</span>
                <span className="font-medium">{formatDate(fallbackDates.disbursed)}</span>
              </div>
            )}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">No timeline events recorded yet.</p>
        )}

        {/* Voter Breakdown (Issue #402) */}
        <div className="border-border mt-6 border-t pt-4">
          <h4 className="text-foreground mb-2 text-sm font-semibold">Voter Breakdown</h4>
          {isPrivate ? (
            <p className="text-muted-foreground text-xs">
              Private proposal — individual choices are confidential ({votes.length} commitment
              {votes.length === 1 ? '' : 's'} recorded).
            </p>
          ) : votes.length === 0 ? (
            <p className="text-muted-foreground text-xs">No individual voter records available.</p>
          ) : (
            <div className="space-y-2">
              {votes.map((v, i) => (
                <div
                  key={`${v.voter}-${i}`}
                  className="bg-muted/40 flex items-center justify-between rounded-lg p-2 text-xs"
                >
                  <AddressLink address={v.voter} className="text-foreground" />
                  <div className="flex items-center gap-2">
                    {v.weight !== undefined && (
                      <span className="text-muted-foreground">weight: {v.weight}</span>
                    )}
                    {v.support === true && (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-400">
                        Voted For
                      </span>
                    )}
                    {v.support === false && (
                      <span className="rounded bg-red-100 px-1.5 py-0.5 font-medium text-red-800 dark:bg-red-950/50 dark:text-red-400">
                        Voted Against
                      </span>
                    )}
                    {v.support === null && (
                      <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5">
                        Commitment
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
