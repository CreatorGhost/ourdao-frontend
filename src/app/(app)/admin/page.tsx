'use client'

import { useState, type FormEvent, type ReactNode } from 'react'
import {
  ShieldCheckIcon,
  UsersIcon,
  ChartBarIcon,
  ExclamationTriangleIcon,
  ClockIcon,
  PlayIcon,
  TrashIcon,
} from '@/lib/icons'
import {
  useUserData,
  useDAOStats,
  useAdmins,
  useAdminActions,
  useAdminLog,
  useFailedEvents,
  usePauserActions,
  usePolicyUpdateActions,
  usePendingPolicyUpdate,
  useRawLoanPolicy,
} from '@/hooks/useDAO'
import { useAuditLog } from '@/hooks/dao/proposal-reads'
import {
  useReEvaluateFailedEvent,
  useBatchResolveFailedEvents,
} from '@/hooks/dao/failed-events'
import type { FailedEventResolution } from '@/lib/backend'
import {
  QuarantineEventRow,
  getQuarantineSeverity,
  type QuarantineSeverity,
} from '@/components/QuarantineEventRow'
import { AddressLink } from '@/components/AddressLink'
import { LoadError } from '@/components/LoadError'
import { useAnnounceLoad } from '@/lib/useAnnounceLoad'
import { formatToken, formatDate, formatThreshold } from '@/lib/utils'
import { formatStellarAddress, isStellarAddress } from '@/lib/stellar'
import { LoadingSpinner } from '@/components/ui/skeleton'
import { PageHeader } from '@/components/PageHeader'
import { StatCard } from '@/components/ui/stat-card'
import { useNow } from '@/hooks/useNow'
import type { LoanPolicy } from '@/lib/dao-client'

type Tab = 'overview' | 'governance' | 'policy' | 'activity' | 'quarantined'

const TABS: { id: Tab; name: string; icon: ReactNode }[] = [
  { id: 'overview', name: 'Overview', icon: <ChartBarIcon className="h-4 w-4" /> },
  { id: 'governance', name: 'Governance', icon: <UsersIcon className="h-4 w-4" /> },
  { id: 'policy', name: 'Policy & Pauser', icon: <ShieldCheckIcon className="h-4 w-4" /> },
  { id: 'activity', name: 'Activity Log', icon: <ClockIcon className="h-4 w-4" /> },
  {
    id: 'quarantined',
    name: 'Quarantined Events',
    icon: <ExclamationTriangleIcon className="h-4 w-4" />,
  },
]

export default function AdminPage() {
  const userData = useUserData()
  const stats = useDAOStats()
  const [activeTab, setActiveTab] = useState<Tab>('overview')

  if (!userData.isConnected) {
    return (
      <GuardMessage
        icon={
          <ExclamationTriangleIcon className="mx-auto mb-4 h-12 w-12 text-yellow-500 dark:text-yellow-400" />
        }
        title="Wallet Not Connected"
        message="Please connect your wallet to access the admin panel."
      />
    )
  }

  if (userData.isLoading) {
    // Same "not yet known" collapse as isMember (#69) — isAdmin reads false
    // until the query resolves, which would otherwise flash "Access Denied"
    // at real admins on every load. No AppShell wrapper needed — the (app)
    // route-group layout already provides it.
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    )
  }

  if (userData.isError) {
    // isAdmin reads false when the read fails — "Access Denied" would be a lie.
    return (
      <div className="mx-auto mt-8 max-w-md">
        <LoadError what="your admin status" onRetry={userData.refetch} />
      </div>
    )
  }

  if (!userData.isAdmin) {
    return (
      <GuardMessage
        icon={
          <ExclamationTriangleIcon className="mx-auto mb-4 h-12 w-12 text-red-500 dark:text-red-400" />
        }
        title="Access Denied"
        message="You need admin privileges to access this panel."
      />
    )
  }

  return (
    <>
      <PageHeader title="Admin Dashboard" subtitle="Real-time DAO governance and system state." />
      {stats.quarantinedEvents > 0 ? (
        <div className="mx-auto mb-6 flex max-w-7xl items-center gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-amber-600 dark:text-amber-400">
          <ExclamationTriangleIcon className="h-5 w-5 shrink-0" />
          <div className="text-sm">
            <span className="font-semibold">Warning:</span> {stats.quarantinedEvents} quarantined
            event(s) detected. Handlers failed to process these events; some indexer data may be
            delayed or incomplete. Check the <strong>Quarantined Events</strong> tab for details.
          </div>
        </div>
      ) : null}
      <div className="mx-auto max-w-7xl">
        <div className="bg-card border-border rounded-lg border shadow">
          <div className="border-border border-b">
            <nav className="flex space-x-8 px-6">
              {TABS.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center space-x-2 border-b-2 py-4 text-sm font-medium ${
                    activeTab === tab.id
                      ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                      : 'text-muted-foreground hover:text-foreground border-transparent'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.name}</span>
                </button>
              ))}
            </nav>
          </div>
          <div className="p-6">
            {activeTab === 'overview' && <OverviewTab stats={stats} />}
            {activeTab === 'governance' && <GovernanceTab stats={stats} />}
            {activeTab === 'policy' && <PolicyPauserTab />}
            {activeTab === 'activity' && <ActivityTab />}
            {activeTab === 'quarantined' && <QuarantinedEventsTab />}
          </div>
        </div>
      </div>
    </>
  )
}

function GuardMessage({
  icon,
  title,
  message,
}: {
  icon: ReactNode
  title: string
  message: string
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="bg-card rounded-lg p-6 text-center">
        {icon}
        <h2 className="text-foreground mb-2 text-xl font-semibold">{title}</h2>
        <p className="text-muted-foreground">{message}</p>
      </div>
    </div>
  )
}

function OverviewTab({ stats }: { stats: ReturnType<typeof useDAOStats> }) {
  const { pause, unpause, isPending } = useAdminActions()

  return (
    <div className="space-y-6">
      <div
        className={`rounded-lg border p-6 ${
          stats.isPaused
            ? 'border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/30'
            : 'border-green-200 bg-green-50 dark:border-green-900 dark:bg-green-950/30'
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div
              className={`rounded-full p-2 ${stats.isPaused ? 'bg-red-100 dark:bg-red-900/40' : 'bg-green-100 dark:bg-green-900/40'}`}
            >
              <ShieldCheckIcon
                className={`h-6 w-6 ${stats.isPaused ? 'text-red-600 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}
              />
            </div>
            <div>
              <h3
                className={`text-lg font-semibold ${stats.isPaused ? 'text-red-900 dark:text-red-300' : 'text-green-900 dark:text-green-300'}`}
              >
                Contract is {stats.isPaused ? 'Paused' : 'Active'}
              </h3>
              <p
                className={`text-sm ${stats.isPaused ? 'text-red-700 dark:text-red-400' : 'text-green-700 dark:text-green-400'}`}
              >
                {stats.isPaused
                  ? 'All state-changing operations are currently blocked on-chain.'
                  : 'Members can register, vote, and transact normally.'}
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              if (stats.isPaused) {
                if (
                  !window.confirm(
                    'Unpause the DAO? This will re-enable all state-changing operations for every member.'
                  )
                )
                  return
                unpause().catch(() => {})
              } else {
                if (
                  !window.confirm(
                    'Pause the DAO? This will halt new loans, votes, and proposals for every member immediately.'
                  )
                )
                  return
                pause().catch(() => {})
              }
            }}
            disabled={isPending}
            className={`flex items-center space-x-2 rounded-md px-4 py-2 text-white disabled:opacity-50 ${
              stats.isPaused ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            {stats.isPaused ? (
              <PlayIcon className="h-4 w-4" />
            ) : (
              <ExclamationTriangleIcon className="h-4 w-4" />
            )}
            <span>{stats.isPaused ? 'Unpause' : 'Pause'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Active Members"
          value={stats.activeMembers.toLocaleString()}
          sub={`${stats.totalMembers} total ever joined`}
        />
        <StatCard
          label="Active Loans"
          value={stats.activeLoans.toLocaleString()}
          sub={`${stats.totalLoans} total`}
        />
        <StatCard label="Treasury Balance" value={formatToken(stats.treasuryBalance)} />
        <StatCard label="Consensus Threshold" value={formatThreshold(stats.consensusThreshold)} />
      </div>
    </div>
  )
}

function GovernanceTab({ stats }: { stats: ReturnType<typeof useDAOStats> }) {
  const { admins, isLoading, isError: adminsError, refetch } = useAdmins()
  const { addAdmin, removeAdmin, setThreshold, isPending, isSuccess } = useAdminActions()
  const [newAdmin, setNewAdmin] = useState('')
  const [threshold, setThresholdInput] = useState('')

  // Same class of input as the governance proposal form's destination
  // address, validated against the same shared predicate before a
  // transaction is ever built — granting admin rights is among the
  // highest-stakes actions in the app and deserves at least what the
  // withdrawal-adjacent form already has (#66).
  const trimmedNewAdmin = newAdmin.trim()
  const newAdminError = trimmedNewAdmin.length > 0 && !isStellarAddress(trimmedNewAdmin)

  const submitAddAdmin = async (e: FormEvent) => {
    e.preventDefault()
    if (!trimmedNewAdmin || !isStellarAddress(trimmedNewAdmin)) return
    if (
      !window.confirm(
        `Add ${formatStellarAddress(trimmedNewAdmin)} as an admin? This grants full admin privileges.`
      )
    )
      return
    // `run` already toasted the failure; it rethrows for callers that need to
    // react, but a form handler has nothing to add, so swallow it here (#316).
    try {
      await addAdmin(trimmedNewAdmin)
    } catch {
      return
    }
    setNewAdmin('')
    refetch()
  }

  const submitThreshold = async (e: FormEvent) => {
    e.preventDefault()
    const bps = Number(threshold)
    if (!Number.isInteger(bps) || bps <= 0 || bps > 10_000) return
    if (
      !window.confirm(
        `Update consensus threshold from ${formatThreshold(stats.consensusThreshold)} to ${formatThreshold(bps)}? This changes the approval bar for every open proposal.`
      )
    )
      return
    try {
      await setThreshold(bps)
    } catch {
      return
    }
    setThresholdInput('')
  }

  return (
    <div className="space-y-6">
      <div className="bg-card border-border rounded-lg border">
        <div className="border-border flex items-center justify-between border-b px-6 py-4">
          <h3 className="text-foreground text-lg font-semibold">Admins ({admins.length})</h3>
        </div>
        <div className="divide-border divide-y">
          {isLoading && <div className="text-muted-foreground px-6 py-4 text-sm">Loading…</div>}
          {adminsError && (
            <LoadError what="the admin list" onRetry={() => void refetch()} className="m-4" />
          )}
          {admins.map((addr) => (
            <div key={addr} className="flex items-center justify-between px-6 py-3">
              <AddressLink address={addr} className="text-foreground text-sm" />
              <button
                onClick={async () => {
                  if (
                    !window.confirm(
                      `Remove admin ${formatStellarAddress(addr)}? This action requires a remaining admin to re-add them.`
                    )
                  )
                    return
                  try {
                    await removeAdmin(addr)
                  } catch {
                    return
                  }
                  refetch()
                }}
                disabled={isPending || admins.length <= 1}
                title={admins.length <= 1 ? 'Cannot remove the last admin' : 'Remove admin'}
                className="flex items-center space-x-1 text-sm text-red-600 hover:text-red-800 disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400 dark:hover:text-red-300"
              >
                <TrashIcon className="h-4 w-4" />
                <span>Remove</span>
              </button>
            </div>
          ))}
        </div>
        <form
          onSubmit={submitAddAdmin}
          className="border-border flex items-start space-x-2 border-t p-6"
        >
          <div className="flex-1">
            <input
              type="text"
              value={newAdmin}
              onChange={(e) => setNewAdmin(e.target.value)}
              placeholder="G… address to add as admin"
              aria-label="Address to add as admin"
              aria-invalid={newAdminError}
              className="border-input dark:bg-muted dark:text-foreground w-full rounded-md border px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
              aria-describedby={newAdminError ? 'new-admin-error' : undefined}
              className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
            />
            {newAdminError && (
              <p id="new-admin-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
                Enter a valid Stellar destination address (G… or C…)
              </p>
            )}
          </div>
          <button
            type="submit"
            disabled={isPending || !trimmedNewAdmin || !isStellarAddress(trimmedNewAdmin)}
            className="rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            Add Admin
          </button>
        </form>
      </div>

      <div className="bg-card border-border rounded-lg border">
        <div className="border-border border-b px-6 py-4">
          <h3 className="text-foreground text-lg font-semibold">Consensus Threshold</h3>
          <p className="text-muted-foreground text-sm">
            Currently {formatThreshold(stats.consensusThreshold)} of active members, in basis
            points.
          </p>
        </div>
        <form onSubmit={submitThreshold} className="flex space-x-2 p-6">
          <input
            type="number"
            min={1}
            max={10_000}
            value={threshold}
            onChange={(e) => setThresholdInput(e.target.value)}
            aria-label="Consensus threshold in basis points"
            placeholder="e.g. 5100 for 51%"
            className="border-input dark:bg-muted dark:text-foreground flex-1 rounded-md border px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={isPending || !threshold}
            className="rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            Update Threshold
          </button>
        </form>
        {isSuccess && (
          <p className="px-6 pb-4 text-sm text-green-600 dark:text-green-400">Updated.</p>
        )}
      </div>
    </div>
  )
}

function PolicyPauserTab() {
  const { setPauser, revokePauser, isPending: pauserPending } = usePauserActions()
  const { proposePolicyUpdate, executePolicyUpdate, cancelPolicyUpdate, isPending: policyPending } = usePolicyUpdateActions()
  const [pauserAddr, setPauserAddr] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [interestBps, setInterestBps] = useState('')
  const [maxDuration, setMaxDuration] = useState('')

  const submitSetPauser = async (e: FormEvent) => {
    e.preventDefault()
    const addr = pauserAddr.trim()
    if (!addr) return
    if (!window.confirm(`Grant pause rights to ${addr}?`)) return
    try { await setPauser(addr) } catch { return }
    setPauserAddr('')
  }

  const submitRevokePauser = async () => {
    if (!window.confirm('Revoke the current pauser role?')) return
    try { await revokePauser() } catch { return }
  }

  const submitPropose = async (e: FormEvent) => {
    e.preventDefault()
    const amount = Number(maxAmount)
    const bps = Number(interestBps)
    const dur = Number(maxDuration)
    if (!amount || !bps || !dur) return
    if (!window.confirm(`Propose policy update: max loan ${amount}, interest ${bps} bps, duration ${dur} ledgers?`)) return
    try {
      await proposePolicyUpdate({
        max_loan_amount: BigInt(amount),
        interest_rate_bps: bps,
        max_loan_duration_ledgers: dur,
      } as any)
    } catch { return }
    setMaxAmount(''); setInterestBps(''); setMaxDuration('')
  }

  return (
    <div className="space-y-6">
      {/* Pauser role */}
      <div className="bg-card rounded-lg border border-border">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Pauser Role</h3>
          <p className="text-sm text-muted-foreground">Grant or revoke the right to pause the DAO without full admin privileges.</p>
        </div>
        <form onSubmit={submitSetPauser} className="p-6 flex items-start space-x-2">
          <input
            type="text"
            value={pauserAddr}
            onChange={(e) => setPauserAddr(e.target.value)}
            placeholder="G… address to grant pauser role"
            aria-label="Pauser address"
            className="flex-1 px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
          />
          <button
            type="submit"
            disabled={pauserPending || !pauserAddr.trim()}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            Set Pauser
          </button>
        </form>
        <div className="px-6 pb-6">
          <button
            onClick={submitRevokePauser}
            disabled={pauserPending}
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
          >
            Revoke Pauser
          </button>
        </div>
      </div>

      {/* Policy update flow */}
      <div className="bg-card rounded-lg border border-border">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Loan Policy Update</h3>
          <p className="text-sm text-muted-foreground">Propose, execute, or cancel the governed policy-update flow.</p>
        </div>
        <form onSubmit={submitPropose} className="p-6 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Max Loan Amount</label>
              <input
                type="number"
                min={1}
                value={maxAmount}
                onChange={(e) => setMaxAmount(e.target.value)}
                placeholder="stroops"
                aria-label="Max loan amount in stroops"
                className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Interest Rate (bps)</label>
              <input
                type="number"
                min={1}
                max={10000}
                value={interestBps}
                onChange={(e) => setInterestBps(e.target.value)}
                placeholder="e.g. 500 = 5%"
                aria-label="Interest rate in basis points"
                className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Max Duration (ledgers)</label>
              <input
                type="number"
                min={1}
                value={maxDuration}
                onChange={(e) => setMaxDuration(e.target.value)}
                placeholder="ledgers"
                aria-label="Max loan duration in ledgers"
                className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={policyPending || !maxAmount || !interestBps || !maxDuration}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            Propose Update
          </button>
        </form>
        <div className="px-6 pb-6 flex space-x-3">
          <button
            onClick={async () => {
              if (!window.confirm('Execute the pending policy update?')) return
              try { await executePolicyUpdate() } catch { return }
            }}
            disabled={policyPending}
            className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50"
          >
            Execute Update
          </button>
          <button
            onClick={async () => {
              if (!window.confirm('Cancel the pending policy update?')) return
              try { await cancelPolicyUpdate() } catch { return }
            }}
            disabled={policyPending}
            className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700 disabled:opacity-50"
          >
            Cancel Update
          </button>
        </div>
      </div>

      <PauserSection />
      <TokenWhitelistSection />
    </div>
  )
}

/** Pauser assignment controls (#629). The pauser can pause but only an admin
 *  can unpause (per the contract CHANGELOG, #319). */
function PauserSection() {
  const { setPauser, revokePauser, isPending } = usePauserActions()
  const [pauserAddr, setPauserAddr] = useState('')

  const trimmed = pauserAddr.trim()
  const addrError = trimmed.length > 0 && !isStellarAddress(trimmed)

  const submitSetPauser = async (e: FormEvent) => {
    e.preventDefault()
    if (!trimmed || !isStellarAddress(trimmed)) return
    if (!window.confirm(`Set ${formatStellarAddress(trimmed)} as the pauser? They will be able to pause the DAO, but only an admin can unpause it.`)) return
    try {
      await setPauser(trimmed)
    } catch {
      return
    }
    setPauserAddr('')
  }

  const submitRevoke = async () => {
    if (!window.confirm('Revoke the pauser role? The current pauser will no longer be able to pause the DAO. Only an admin can pause it afterwards.')) return
    try {
      await revokePauser()
    } catch {
      return
    }
  }

  return (
    <div className="bg-card border-border rounded-lg border">
      <div className="border-border border-b px-6 py-4">
        <h3 className="text-foreground text-lg font-semibold">Admin/Governance Event History</h3>
        <p className="text-muted-foreground text-sm">
          Indexed on-chain events: admin add/remove, threshold and policy changes, pause/unpause.
        </p>
      </div>
      <div className="divide-border divide-y">
        {isLoading && <div className="text-muted-foreground px-6 py-4 text-sm">Loading…</div>}
        {isError && (
          <LoadError
            what="the admin event history"
            onRetry={() => void refetch()}
            className="m-4"
          />
        )}
        {!isLoading && !isError && entries.length === 0 && (
          <div className="text-muted-foreground px-6 py-8 text-center">
            No admin/governance events indexed yet.
          </div>
        )}
        {entries.map((entry) => (
          <div key={entry.id} className="flex items-center justify-between px-6 py-3">
            <div className="flex items-center space-x-3">
              <span className="bg-muted text-foreground rounded px-2 py-1 font-mono text-xs">
                {entry.symbol}
              </span>
              <span className="text-foreground text-sm">Ledger {entry.ledger}</span>
            </div>
            <span className="text-muted-foreground text-xs">{formatDate(entry.closedAt)}</span>
          </div>
        ))}
      </div>

      {/* Propose addition form */}
      <form onSubmit={submitPropose} className="p-6 flex items-start space-x-2 border-t border-border">
        <div className="flex-1">
          <label className="text-sm font-medium text-foreground mb-1 block">Propose token addition</label>
          <input
            type="text"
            value={tokenAddr}
            onChange={(e) => setTokenAddr(e.target.value)}
            placeholder="Token contract address (C…)"
            aria-label="Token address to propose"
            aria-invalid={addrError}
            aria-describedby={addrError ? 'token-addr-error' : undefined}
            className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
          />
          {addrError && (
            <p id="token-addr-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
              Enter a valid Stellar contract address (C…)
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={isPending || !trimmed || !isStellarAddress(trimmed)}
          className="mt-6 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
        >
          Propose
        </button>
      </form>

      {/* Execute addition form */}
      <form onSubmit={submitExecute} className="p-6 pt-0 flex items-start space-x-2">
        <div className="flex-1">
          <label className="text-sm font-medium text-foreground mb-1 block">Execute token addition</label>
          <p className="text-xs text-muted-foreground mb-1">
            Available 48 hours after the proposal. Enter the same token address you proposed.
          </p>
          <input
            type="text"
            value={executeAddr}
            onChange={(e) => setExecuteAddr(e.target.value)}
            placeholder="Token contract address (C…)"
            aria-label="Token address to execute"
            aria-invalid={executeError}
            aria-describedby={executeError ? 'execute-addr-error' : undefined}
            className="w-full px-3 py-2 border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-muted dark:text-foreground"
          />
          {executeError && (
            <p id="execute-addr-error" className="mt-1 text-sm text-red-600 dark:text-red-400">
              Enter a valid Stellar contract address (C…)
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={isPending || !executeTrimmed || !isStellarAddress(executeTrimmed)}
          className="mt-6 px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700 disabled:opacity-50 dark:bg-green-500 dark:hover:bg-green-600"
        >
          Execute
        </button>
      </form>
    </div>
  )
}

function ActivityTab() {
  const PAGE_SIZE = 20
  const [auditLimit, setAuditLimit] = useState(PAGE_SIZE)
  const { entries, isLoading, isError, refetch } = useAdminLog(100)
  const {
    entries: auditEntries,
    isLoading: auditLoading,
    isError: auditError,
    refetch: refetchAudit,
  } = useAuditLog(auditLimit)
  useAnnounceLoad('Admin event history', isLoading, isError)

  return (
    <div className="space-y-6">
      {/* Backend audit log (#555) — records admin actions like pause/unpause,
          admin add/remove, threshold changes, reorg clears. */}
      <div className="bg-card rounded-lg border border-border">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">Admin Audit Log</h3>
          <p className="text-sm text-muted-foreground">
            Backend-recorded admin actions: pause/unpause, admin changes, threshold updates, reorg clears, re-evaluations.
          </p>
        </div>
        <div className="divide-y divide-border">
          {auditLoading && <div className="px-6 py-4 text-sm text-muted-foreground">Loading audit log…</div>}
          {auditError && <LoadError what="the audit log" onRetry={() => void refetchAudit()} className="m-4" />}
          {!auditLoading && !auditError && auditEntries.length === 0 && (
            <div className="px-6 py-8 text-center text-muted-foreground">
              No admin audit log entries yet.
            </div>
          )}
          {auditEntries.map((entry) => (
            <div key={entry.id} className="px-6 py-3 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <span className="px-2 py-1 text-xs font-mono bg-muted text-foreground rounded">
                  {entry.action}
                </span>
                {entry.actor && (
                  <span className="text-sm text-muted-foreground">{formatStellarAddress(entry.actor)}</span>
                )}
                {entry.ledger != null && (
                  <span className="text-sm text-muted-foreground">Ledger {entry.ledger}</span>
                )}
              </div>
              <span className="text-xs text-muted-foreground">{formatDate(entry.created_at)}</span>
            </div>
          ))}
          {!auditLoading && !auditError && auditEntries.length >= auditLimit && (
            <div className="px-6 py-3 flex justify-center">
              <button
                type="button"
                onClick={() => setAuditLimit((prev) => prev + PAGE_SIZE)}
                className="rounded border border-border bg-muted px-4 py-1.5 text-xs font-medium text-foreground hover:bg-muted/80"
              >
                Load older entries
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Indexed on-chain event history */}
      <div className="bg-card rounded-lg border border-border">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="text-lg font-semibold text-foreground">
            Admin/Governance Event History
          </h3>
          <p className="text-sm text-muted-foreground">
            Indexed on-chain events: admin add/remove, threshold and policy changes, pause/unpause.
          </p>
        </div>
        <div className="divide-y divide-border">
          {isLoading && <div className="px-6 py-4 text-sm text-muted-foreground">Loading…</div>}
          {isError && <LoadError what="the admin event history" onRetry={() => void refetch()} className="m-4" />}
          {!isLoading && !isError && entries.length === 0 && (
            <div className="px-6 py-8 text-center text-muted-foreground">
              No admin/governance events indexed yet.
            </div>
          )}
          {entries.map((entry) => (
            <div key={entry.id} className="px-6 py-3 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <span className="px-2 py-1 text-xs font-mono bg-muted text-foreground rounded">
                  {entry.symbol}
                </span>
                <span className="text-sm text-foreground">Ledger {entry.ledger}</span>
              </div>
              <span className="text-xs text-muted-foreground">{formatDate(entry.closedAt)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export type QuarantineDateRange = 'all' | '24h' | '7d' | '30d'

export interface QuarantineFilterPreset {
  id: string
  name: string
  severity: QuarantineSeverity
  dateRange: QuarantineDateRange
}

const QUARANTINE_PAGE_SIZE = 10
const MAX_FILTER_PRESETS = 3

const DATE_RANGE_MS: Record<Exclude<QuarantineDateRange, 'all'>, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '7d': 7 * 24 * 60 * 60 * 1000,
  '30d': 30 * 24 * 60 * 60 * 1000,
}

function QuarantinedEventsTab() {
  const { failedEvents, isLoading, isError, refetch } = useFailedEvents()
  const {
    reEvaluate,
    isPending: isReEvaluating,
    error: reEvaluateError,
    result: reEvaluateResult,
  } = useReEvaluateFailedEvent()
  const {
    batchResolve,
    isPending: isResolving,
    error: batchError,
    result: batchResult,
  } = useBatchResolveFailedEvents()
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [resolution, setResolution] = useState<FailedEventResolution | ''>('')
  const [note, setNote] = useState('')
  const [severityFilter, setSeverityFilter] = useState<QuarantineSeverity>('all')
  const [dateRangeFilter, setDateRangeFilter] = useState<QuarantineDateRange>('all')
  const [page, setPage] = useState(1)
  const [presets, setPresets] = useState<QuarantineFilterPreset[]>([])
  const [newPresetName, setNewPresetName] = useState('')
  const [editingPresetId, setEditingPresetId] = useState<string | null>(null)
  const [editingPresetName, setEditingPresetName] = useState('')

  const filteredEvents = failedEvents.filter((ev) => {
    if (severityFilter !== 'all' && getQuarantineSeverity(ev) !== severityFilter) {
      return false
    }
    if (dateRangeFilter !== 'all') {
      const ts = Date.parse(ev.created_at)
      if (Number.isNaN(ts) || Date.now() - ts > DATE_RANGE_MS[dateRangeFilter]) {
        return false
      }
    }
    return true
  })

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / QUARANTINE_PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedEvents = filteredEvents.slice(
    (currentPage - 1) * QUARANTINE_PAGE_SIZE,
    currentPage * QUARANTINE_PAGE_SIZE
  )

  const numericIds = paginatedEvents
    .map((ev) => Number(ev.id))
    .filter((id) => Number.isInteger(id) && id > 0)
  const allSelected = numericIds.length > 0 && numericIds.every((id) => selectedIds.includes(id))
  const isBusy = isReEvaluating || isResolving

  const toggleAll = () => {
    setSelectedIds(allSelected ? [] : numericIds)
  }
  const toggleOne = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((value) => value !== id) : [...prev, id]))
  }

  const handleSeverityChange = (next: QuarantineSeverity) => {
    setSeverityFilter(next)
    setPage(1)
  }

  const handleDateRangeChange = (next: QuarantineDateRange) => {
    setDateRangeFilter(next)
    setPage(1)
  }

  const saveCurrentPreset = () => {
    if (presets.length >= MAX_FILTER_PRESETS) return
    const name = newPresetName.trim() || `Preset ${presets.length + 1}`
    setPresets((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${prev.length}`,
        name,
        severity: severityFilter,
        dateRange: dateRangeFilter,
      },
    ])
    setNewPresetName('')
  }

  const applyPreset = (preset: QuarantineFilterPreset) => {
    setSeverityFilter(preset.severity)
    setDateRangeFilter(preset.dateRange)
    setPage(1)
  }

  const startRenamePreset = (preset: QuarantineFilterPreset) => {
    setEditingPresetId(preset.id)
    setEditingPresetName(preset.name)
  }

  const commitRenamePreset = (id: string) => {
    const trimmed = editingPresetName.trim()
    if (trimmed) {
      setPresets((prev) =>
        prev.map((preset) => (preset.id === id ? { ...preset, name: trimmed } : preset))
      )
    }
    setEditingPresetId(null)
    setEditingPresetName('')
  }

  const deletePreset = (id: string) => {
    setPresets((prev) => prev.filter((preset) => preset.id !== id))
    if (editingPresetId === id) {
      setEditingPresetId(null)
      setEditingPresetName('')
    }
  }

  const submitBatch = async (event: FormEvent) => {
    event.preventDefault()
    if (!resolution || selectedIds.length === 0) return
    const message = `Resolve ${selectedIds.length} selected quarantined event(s) as ${resolution}?`
    if (!window.confirm(message)) return
    const outcome = await batchResolve({ ids: selectedIds, resolution, note: note.trim() || undefined })
    if (outcome) {
      setSelectedIds([])
      setResolution('')
      setNote('')
    }
  }

  const activeError = reEvaluateError ?? batchError

  return (
    <div className="bg-card border-border rounded-lg border">
      <div className="border-border border-b px-6 py-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-foreground text-lg font-semibold">Quarantined / Failed Events</h3>
          <p className="text-muted-foreground text-sm">
            Events that failed indexer handler processing and are quarantined for investigation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Severity</span>
            <select
              aria-label="Filter by severity"
              value={severityFilter}
              onChange={(e) => handleSeverityChange(e.target.value as QuarantineSeverity)}
              className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            >
              <option value="all">All</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Date range</span>
            <select
              aria-label="Filter by date range"
              value={dateRangeFilter}
              onChange={(e) => handleDateRangeChange(e.target.value as QuarantineDateRange)}
              className="rounded border border-input bg-background px-2 py-1 text-xs text-foreground"
            >
              <option value="all">All time</option>
              <option value="24h">Last 24h</option>
              <option value="7d">Last 7d</option>
              <option value="30d">Last 30d</option>
            </select>
          </label>
        </div>
      </div>

      <div className="border-border bg-muted/20 flex flex-wrap items-center justify-between gap-3 border-b px-6 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {presets.length === 0 ? (
            <span className="text-xs text-muted-foreground">
              No saved filter presets (up to {MAX_FILTER_PRESETS}).
            </span>
          ) : (
            presets.map((preset) => {
              const isActive =
                preset.severity === severityFilter && preset.dateRange === dateRangeFilter
              const isEditing = editingPresetId === preset.id
              return (
                <div
                  key={preset.id}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs ${
                    isActive
                      ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-border bg-background text-foreground'
                  }`}
                >
                  {isEditing ? (
                    <>
                      <input
                        type="text"
                        aria-label="Rename preset"
                        value={editingPresetName}
                        onChange={(e) => setEditingPresetName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            commitRenamePreset(preset.id)
                          }
                        }}
                        className="w-24 rounded border border-input bg-background px-1.5 py-0.5 text-xs text-foreground"
                      />
                      <button
                        type="button"
                        aria-label="Save preset name"
                        onClick={() => commitRenamePreset(preset.id)}
                        className="font-medium text-blue-600 hover:underline dark:text-blue-400"
                      >
                        Save
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => applyPreset(preset)}
                        className="font-medium hover:underline"
                      >
                        {preset.name}
                      </button>
                      <button
                        type="button"
                        aria-label={`Rename preset ${preset.name}`}
                        onClick={() => startRenamePreset(preset)}
                        className="ml-1 text-muted-foreground hover:text-foreground"
                        title="Rename preset"
                      >
                        ✎
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    aria-label={`Delete preset ${preset.name}`}
                    onClick={() => deletePreset(preset.id)}
                    className="ml-0.5 text-muted-foreground hover:text-red-600 dark:hover:text-red-400"
                    title="Delete preset"
                  >
                    ×
                  </button>
                </div>
              )
            })
          )}
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Filter preset name"
            placeholder="Preset name"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            className="rounded border border-input bg-background px-2.5 py-1 text-xs text-foreground"
          />
          <button
            type="button"
            disabled={presets.length >= MAX_FILTER_PRESETS}
            onClick={saveCurrentPreset}
            className="rounded border border-border bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80 disabled:opacity-50"
          >
            Save current filter
          </button>
        </div>
      </div>

      {activeError && (
        <div
          role="alert"
          className="mx-6 mt-4 rounded border border-red-300 bg-red-50 px-4 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/30 dark:text-red-300"
        >
          {activeError}
        </div>
      )}

      {batchResult && (
        <div className="mx-6 mt-4 rounded border border-green-300 bg-green-50 px-4 py-2 text-sm text-green-700 dark:border-green-800 dark:bg-green-950/30 dark:text-green-300">
          Resolved {batchResult.resolved} event(s).
        </div>
      )}

      {!isLoading && !isError && filteredEvents.length > 0 && (
        <form
          onSubmit={submitBatch}
          className="border-border bg-muted/30 flex flex-wrap items-center gap-4 border-b px-6 py-3"
        >
          <label className="flex items-center gap-2 text-xs font-medium text-foreground">
            <input
              type="checkbox"
              aria-label="Select all"
              checked={allSelected}
              onChange={toggleAll}
            />
            <span>Select all</span>
          </label>
          <div className="flex items-center gap-3 text-xs text-foreground">
            <label className="flex items-center gap-1">
              <input
                type="radio"
                name="quarantine-resolution"
                value="resolved"
                checked={resolution === 'resolved'}
                onChange={() => setResolution('resolved')}
              />
              <span>resolved</span>
            </label>
            <label className="flex items-center gap-1">
              <input
                type="radio"
                name="quarantine-resolution"
                value="ignored"
                checked={resolution === 'ignored'}
                onChange={() => setResolution('ignored')}
              />
              <span>ignored</span>
            </label>
          </div>
          <input
            type="text"
            aria-label="Note (optional)"
            placeholder="Note (optional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="rounded border border-input bg-background px-2.5 py-1 text-xs text-foreground"
          />
          <button
            type="submit"
            disabled={isBusy || !resolution || selectedIds.length === 0}
            className="rounded bg-blue-600 px-3 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            Resolve selected
          </button>
        </form>
      )}

      <div className="divide-border divide-y">
        {isLoading && (
          <div className="text-muted-foreground px-6 py-4 text-sm">Loading quarantined events…</div>
        )}
        {isError && (
          <LoadError what="quarantined events" onRetry={() => void refetch()} className="m-4" />
        )}
        {!isLoading && !isError && filteredEvents.length === 0 && (
          <div className="text-muted-foreground px-6 py-8 text-center">
            No quarantined events found. All handlers operating cleanly.
          </div>
        )}
        {paginatedEvents.map((ev) => (
          <QuarantineEventRow
            key={ev.id}
            event={ev}
            selected={selectedIds.includes(Number(ev.id))}
            isBusy={isBusy}
            stillFailing={
              reEvaluateResult?.eventId === ev.id && reEvaluateResult.status === 'still_failing'
            }
            onToggleSelect={toggleOne}
            onReEvaluate={(id) => void reEvaluate(id)}
          />
        ))}
      </div>

      {!isLoading && !isError && totalPages > 1 && (
        <div className="border-border flex items-center justify-between border-t px-6 py-3 text-xs text-muted-foreground">
          <span>
            Page {currentPage} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="rounded border border-border bg-muted px-2.5 py-1 font-medium text-foreground hover:bg-muted/80 disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              className="rounded border border-border bg-muted px-2.5 py-1 font-medium text-foreground hover:bg-muted/80 disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

// Every LoanPolicy field, in the order the contract stores them. Units follow
// the contract: basis points (bps), seconds (s), or stroops for the membership fee.
const POLICY_FIELDS: { key: keyof LoanPolicy; label: string }[] = [
  { key: 'min_interest_rate', label: 'Min interest rate (bps)' },
  { key: 'max_interest_rate', label: 'Max interest rate (bps)' },
  { key: 'max_loan_duration', label: 'Max loan duration (s)' },
  { key: 'max_loan_to_treasury_ratio', label: 'Max loan to treasury ratio (bps)' },
  { key: 'membership_contribution', label: 'Membership contribution (stroops)' },
  { key: 'min_membership_duration', label: 'Min membership duration (s)' },
  { key: 'cooldown_period', label: 'Cooldown period (s)' },
  { key: 'editing_period', label: 'Editing period (s)' },
  { key: 'voting_period', label: 'Voting period (s)' },
  { key: 'quorum_bps', label: 'Quorum (bps)' },
  { key: 'default_grace_period', label: 'Default grace period (s)' },
  { key: 'default_penalty_bps', label: 'Default penalty (bps)' },
]

function formatPolicyValue(value: unknown): string {
  return value === undefined || value === null ? '—' : String(value)
}

function formatTimeLeft(seconds: number): string {
  if (seconds <= 0) return 'Ready to execute'
  const days = Math.floor(seconds / 86_400)
  const hours = Math.floor((seconds % 86_400) / 3_600)
  const minutes = Math.floor((seconds % 3_600) / 60)
  if (days === 0 && hours === 0 && minutes === 0) return 'Executable in less than a minute'
  return `Executable in ${days}d ${hours}h ${minutes}m`
}

/** Shows a queued policy change beside the live values. Renders nothing when no
 *  update is pending. Changed fields are marked in text, not only by colour. */
function PendingPolicyUpdatePanel() {
  const { pending } = usePendingPolicyUpdate()
  const current = useRawLoanPolicy()
  const nowMs = useNow()
  const { executePolicyUpdate, cancelPolicyUpdate, isPending: busy } = usePolicyUpdateActions()

  if (!pending) return null

  const nowSec = nowMs == null ? null : Math.floor(nowMs / 1000)
  const timeLeft =
    nowSec == null ? 'Checking time left…' : formatTimeLeft(pending.executionTime - nowSec)
  const ready = nowSec != null && nowSec >= pending.executionTime

  const onExecute = async () => {
    if (!ready) return
    if (!window.confirm('Execute the pending policy update? The new loan policy applies to every member immediately.')) return
    try {
      await executePolicyUpdate()
    } catch {
      // `run` has already shown the failure; nothing more to do here.
    }
  }

  const onCancel = async () => {
    if (!window.confirm('Cancel the pending policy update? Its proposed values will be discarded.')) return
    try {
      await cancelPolicyUpdate()
    } catch {
      // `run` has already shown the failure; nothing more to do here.
    }
  }

  return (
    <section aria-labelledby="pending-policy-heading" className="rounded-lg border border-border bg-card">
      <div className="px-6 py-4 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="pending-policy-heading" className="text-lg font-semibold text-foreground">
            Pending policy update
          </h3>
          <p className="text-sm text-muted-foreground">
            Proposed {new Date(pending.proposedAt * 1000).toLocaleString()}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`text-sm font-medium ${
              ready ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'
            }`}
          >
            {timeLeft}
          </span>
          <button
            type="button"
            onClick={onCancel}
            disabled={!pending || busy}
            className="px-3 py-2 rounded-md border border-border text-sm text-foreground hover:bg-muted disabled:opacity-50"
          >
            Cancel update
          </button>
          <button
            type="button"
            onClick={onExecute}
            disabled={!ready || busy}
            title={ready ? 'Apply the pending update' : 'Available once the timelock has passed'}
            className="px-3 py-2 rounded-md bg-blue-600 text-white text-sm hover:bg-blue-700 disabled:opacity-50 dark:bg-blue-500 dark:hover:bg-blue-600"
          >
            Execute update
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th scope="col" className="px-6 py-2 font-medium">Setting</th>
              <th scope="col" className="px-6 py-2 font-medium">Current</th>
              <th scope="col" className="px-6 py-2 font-medium">Proposed</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {POLICY_FIELDS.map(({ key, label }) => {
              const before = current?.[key]
              const proposed = pending.policy[key]
              const changed = before !== undefined && String(before) !== String(proposed)
              return (
                <tr key={key}>
                  <th scope="row" className="px-6 py-2 text-left font-normal text-foreground">{label}</th>
                  <td className="px-6 py-2 font-mono text-muted-foreground">{formatPolicyValue(before)}</td>
                  <td className="px-6 py-2 font-mono text-foreground">
                    {formatPolicyValue(proposed)}
                    {changed && (
                      <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 font-sans text-xs text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                        Changed
                      </span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
