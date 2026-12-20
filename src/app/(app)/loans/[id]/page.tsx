'use client'

import { useState, useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import Link from 'next/link'
import {
  ClockIcon,
  CheckCircleIcon,
  XCircleIcon,
  EyeIcon,
  DocumentTextIcon,
  CalendarIcon,
  CurrencyDollarIcon,
  ChartBarIcon,
  ExclamationTriangleIcon,
  HandThumbUpIcon,
  HandThumbDownIcon,
} from '@/lib/icons'
import {
  useUserData,
  useDAOStats,
  useVoting,
  useLoanRepayment,
  useEditLoanProposal,
  useLoanProposal,
  useLoan,
  useLoanTimeline,
  useMarkLoanDefaulted,
  useDisburseApprovedLoan,
  useCancelLoanProposal,
  useProposalDocument,
  useAttachDocument,
  type UILoan,
} from '@/hooks/useDAO'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog'
import { useNow } from '@/hooks/useNow'
import { formatToken, formatDate, calculatePercentage, parseToken } from '@/lib/utils'
import { validatePositiveAmount } from '@/lib/loan-amount-validation'
import { estimatePayoffDate } from '@/lib/payoff'
import { AddressLink } from '@/components/AddressLink'
import {
  BASIS_POINTS,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUS_AWAITING_FUNDS,
  IPFS_GATEWAY,
} from '@/constants'
import toast from 'react-hot-toast'
import { PageHeader } from '@/components/PageHeader'
import { DocumentHistory } from '@/components/DocumentHistory'
import { ProposalTimeline } from '@/components/ProposalTimeline'

export default function LoanDetailsPage() {
  const params = useParams()
  const router = useRouter()
  const userData = useUserData()
  const { activeMembers, isPaused, treasuryBalance, maxLoanToTreasuryRatio } = useDAOStats()
  const { voteOnProposal, isPending: isVoting } = useVoting()
  const { editLoanProposal, isPending: isEditing } = useEditLoanProposal()
  const { repayLoan, repayLoanPartial, isPending: isRepaying } = useLoanRepayment()
  const { markLoanDefaulted, isPending: isMarkingDefaulted } = useMarkLoanDefaulted()
  const { disburseApprovedLoan, isPending: isFunding } = useDisburseApprovedLoan()
  const { cancelLoanProposal, isPending: isCancelling } = useCancelLoanProposal()
  const now = useNow()

  const loanId = parseInt(params.id as string)
  const { proposal, isLoading, refetch: refetchProposal } = useLoanProposal(loanId)
  // A LoanProposal only tracks the vote; the real disbursed Loan (due date,
  // repayment status) exists once the proposal is Approved (status 3), and
  // the contract guarantees it carries the same id as the proposal.
  const {
    loan: realLoan,
    isLoading: loanLoading,
    refetch: refetchLoan,
  } = useLoan(loanId, proposal?.status === 3)
  const { timeline: loanTimeline } = useLoanTimeline(loanId)
  const { cid: documentCid, refetch: refetchDocument } = useProposalDocument('Loan', loanId)
  const { attach, isPending: attaching } = useAttachDocument()
  const [cidInput, setCidInput] = useState('')
  // CIDv0 = Qm… (46 chars base58) or CIDv1 = b… (multibase base32, 59+ chars)
  const CID_RE = /^(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{58,})$/
  const isCidValid = CID_RE.test(cidInput.trim())
  const [repayAmount, setRepayAmount] = useState('')
  const [repayError, setRepayError] = useState<string | null>(null)

  // Edit state
  const [isEditMode, setIsEditMode] = useState(false)
  const [editAmount, setEditAmount] = useState('')
  const [editError, setEditError] = useState<string | null>(null)

  useEffect(() => {
    if (!isLoading && !proposal) {
      toast.error('Loan not found')
      router.push('/loans')
    }
  }, [isLoading, proposal, router])

  // Default the repayment input to the full outstanding balance
  useEffect(() => {
    if (realLoan) {
      const out = realLoan.totalRepayment - realLoan.amountRepaid
      if (out > BigInt(0) && repayAmount === '') {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setRepayAmount(formatToken(out, { displayDecimals: 7 }))
      }
    }
  }, [realLoan, repayAmount])

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="skeleton h-40 w-full max-w-2xl rounded-xl" />
      </div>
    )
  }

  if (!proposal) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Card className="w-full max-w-md">
          <CardContent className="p-6 text-center">
            <XCircleIcon className="mx-auto mb-4 h-12 w-12 text-red-500 dark:text-red-400" />
            <h3 className="text-foreground mb-2 text-lg font-medium">Loan Not Found</h3>
            <p className="text-muted-foreground mb-4">
              The requested loan proposal does not exist.
            </p>
            <Button asChild>
              <Link href="/loans">Back to Loans</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  const handleVote = async (support: boolean) => {
    await voteOnProposal(loanId, support)
    await refetchProposal()
  }

  const handleEditSubmit = async () => {
    const trimmed = editAmount.trim()
    if (!trimmed) {
      setEditError('Enter an amount')
      return
    }
    if (isNaN(Number(trimmed))) {
      setEditError('Enter a valid number')
      return
    }
    const parsed = parseToken(trimmed)
    if (parsed <= BigInt(0)) {
      setEditError('Amount must be greater than zero')
      return
    }
    setEditError(null)
    try {
      await editLoanProposal(loanId, parsed)
      setIsEditMode(false)
      setEditAmount('')
      await refetchProposal()
      toast.success('Loan amount updated successfully')
    } catch {
      // toast handled in hook
    }
  }

  const handleRepayment = async () => {
    const validation = validatePositiveAmount(repayAmount)
    if (!validation.valid) {
      setRepayError(validation.error)
      return
    }
    const parsed = validation.amount
    if (parsed > outstanding) {
      setRepayError(`Amount exceeds outstanding balance of ${formatToken(outstanding)}`)
      return
    }
    setRepayError(null)
    try {
      if (parsed === outstanding) {
        await repayLoan(loanId)
      } else {
        await repayLoanPartial(loanId, parsed)
      }
      setRepayAmount('')
      await Promise.all([refetchLoan(), refetchProposal()])
    } catch {
      // toast handled in hook
    }
  }

  const handleMarkDefaulted = async () => {
    if (
      !window.confirm(
        "Mark this loan as defaulted? This will slash a share of the borrower's treasury claim and cannot be undone."
      )
    )
      return
    await markLoanDefaulted(loanId)
    refetchLoan()
  }

  // Standalone cancel button (no dialog) confirms with the browser; the
  // dialog-based cancel below relies on the dialog itself as confirmation.
  const handleCancelProposalWithConfirm = async () => {
    if (!window.confirm('Cancel this loan proposal? This cannot be undone.')) return
    try {
      await cancelLoanProposal(loanId)
      refetchProposal()
    } catch {
      /* reported by useWriteAction */
    }
  }

  // Permissionless: any member can complete an approved loan once the treasury
  // can cover it. A failure (e.g. still short of funds) is already surfaced by
  // the write hook as a toast with the contract's plain-language message.
  const handleFundNow = async () => {
    if (
      !window.confirm(
        'Disbursing re-quotes the loan terms from the contract at execution time: the interest rate and repayment schedule may differ from this proposal. Continue?'
      )
    )
      return
    try {
      await disburseApprovedLoan(loanId)
      refetchProposal()
      refetchLoan()
    } catch {
      /* reported by useWriteAction */
    }
  }

  // Returns a human-readable reason why the disburse button is disabled, or
  // null when disbursement should be allowed. Mirrors the contract's checks in
  // loans::approve_and_disburse to surface the reason before the wallet prompt.
  const disburseDisabledReason = (): string | null => {
    if (isPaused) return 'The DAO is paused'
    if (!proposal || !treasuryBalance) return null
    if (treasuryBalance < proposal.amount)
      return 'Treasury balance is insufficient to cover this loan'
    if (maxLoanToTreasuryRatio > 0) {
      const ratioMax = (treasuryBalance * BigInt(maxLoanToTreasuryRatio)) / BigInt(10000)
      if (proposal.amount > ratioMax) return 'Loan amount exceeds the treasury ratio cap'
    }
    return null
  }

  const handleCancelProposal = async () => {
    try {
      await cancelLoanProposal(loanId)
      refetchProposal()
    } catch {
      /* reported by useWriteAction */
    }
  }

  const getStatusIcon = (status: number) => {
    switch (status) {
      case 1:
        return <ClockIcon className="h-6 w-6 text-yellow-500 dark:text-yellow-400" />
      case 2:
        return <ClockIcon className="h-6 w-6 text-blue-500 dark:text-blue-400" />
      case 3:
        return <CheckCircleIcon className="h-6 w-6 text-green-500 dark:text-green-400" />
      case 4:
        return <XCircleIcon className="h-6 w-6 text-red-500 dark:text-red-400" />
      case 7:
        return <ClockIcon className="h-6 w-6 text-amber-500 dark:text-amber-400" />
      default:
        return <ClockIcon className="text-muted-foreground h-6 w-6" />
    }
  }

  const getStatusColor = (status: number) => {
    switch (status) {
      case 1:
        return 'text-yellow-600 bg-yellow-50 border-yellow-200 dark:text-yellow-400 dark:bg-yellow-950/30 dark:border-yellow-900'
      case 2:
        return 'text-blue-600 bg-blue-50 border-blue-200 dark:text-blue-400 dark:bg-blue-950/30 dark:border-blue-900'
      case 3:
        return 'text-green-600 bg-green-50 border-green-200 dark:text-green-400 dark:bg-green-950/30 dark:border-green-900'
      case 4:
        return 'text-red-600 bg-red-50 border-red-200 dark:text-red-400 dark:bg-red-950/30 dark:border-red-900'
      case 7:
        return 'text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-300 dark:bg-amber-950/30 dark:border-amber-900'
      default:
        return 'text-muted-foreground bg-muted border-border'
    }
  }

  const loanStatusClass = (status: UILoan['status']) => {
    switch (status) {
      case 'Active':
        return 'text-blue-700 bg-blue-50 border-blue-200 dark:text-blue-300 dark:bg-blue-950/30 dark:border-blue-900'
      case 'Repaid':
        return 'text-green-700 bg-green-50 border-green-200 dark:text-green-300 dark:bg-green-950/30 dark:border-green-900'
      case 'Defaulted':
        return 'text-red-700 bg-red-50 border-red-200 dark:text-red-300 dark:bg-red-950/30 dark:border-red-900'
    }
  }

  const canVote = () => {
    return (
      now !== null &&
      userData.isMember &&
      proposal.status === 2 &&
      !proposal.hasVoted &&
      proposal.borrower !== userData.address &&
      proposal.votingEndTime > Math.floor(now / 1000)
    )
  }

  const alreadyVoted =
    userData.isMember &&
    proposal.status === 2 &&
    proposal.hasVoted &&
    proposal.borrower !== userData.address

  const isBorrower = () => {
    return userData.address?.toLowerCase() === proposal.borrower.toLowerCase()
  }

  const isInEditingPhase = () => {
    if (!proposal || proposal.status !== 1) return false
    if (!now || !proposal.editingPeriodEnd) return false
    return Math.floor(now / 1000) < proposal.editingPeriodEnd
  }

  const fundingRatioCap = (treasuryBalance * BigInt(maxLoanToTreasuryRatio)) / BigInt(BASIS_POINTS)
  const canFundFromTreasury =
    treasuryBalance >= proposal.amount && proposal.amount <= fundingRatioCap
  const fundingDisabledReason = isPaused
    ? 'The DAO is paused — funding is unavailable.'
    : treasuryBalance < proposal.amount
      ? 'Treasury balance is too low to fund this loan.'
      : proposal.amount > fundingRatioCap
        ? 'Funding this loan would exceed the loan-to-treasury ratio.'
        : null

  const getEditingTimeLeft = () => {
    if (!now || !proposal?.editingPeriodEnd) return ''
    const secondsLeft = proposal.editingPeriodEnd - Math.floor(now / 1000)
    if (secondsLeft <= 0) return 'Editing period ended'
    const hoursLeft = Math.floor(secondsLeft / 3600)
    const minutesLeft = Math.floor((secondsLeft % 3600) / 60)
    if (hoursLeft >= 24) {
      const daysLeft = Math.ceil(hoursLeft / 24)
      return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`
    }
    if (hoursLeft > 0) {
      return `${hoursLeft}h ${minutesLeft}m left`
    }
    return `${minutesLeft}m left`
  }

  const isOverdue =
    realLoan?.status === 'Active' && now !== null && Math.floor(now / 1000) > realLoan.dueTime

  const outstanding = realLoan ? realLoan.totalRepayment - realLoan.amountRepaid : BigInt(0)

  // Estimated interest/principal split for the repayment input.
  // Mirrors the contract's "interest first, then principal" rule (loans.rs);
  // stated as an estimate since the exact on-chain split is computed inside
  // the contract's repay_loan_partial handler and may drift if its formula
  // changes. All bigint, never float.
  const totalInterest = realLoan ? realLoan.totalRepayment - realLoan.principal : BigInt(0)
  const interestPaid = realLoan
    ? realLoan.amountRepaid <= totalInterest
      ? realLoan.amountRepaid
      : totalInterest
    : BigInt(0)
  const outstandingInterest = totalInterest - interestPaid
  const parsedRepayAmountForSplit = (() => {
    const t = repayAmount.trim()
    if (!t || isNaN(Number(t))) return null
    const v = parseToken(t)
    // parseToken returns 0n for invalid; but we already checked NaN, so 0n here is truly zero
    return v
  })()
  const isRepayAmountValidForSplit =
    parsedRepayAmountForSplit !== null &&
    parsedRepayAmountForSplit > BigInt(0) &&
    parsedRepayAmountForSplit <= outstanding
  const interestPortion =
    isRepayAmountValidForSplit && parsedRepayAmountForSplit !== null
      ? parsedRepayAmountForSplit <= outstandingInterest
        ? parsedRepayAmountForSplit
        : outstandingInterest
      : BigInt(0)
  const principalPortion =
    isRepayAmountValidForSplit && parsedRepayAmountForSplit !== null
      ? parsedRepayAmountForSplit - interestPortion
      : BigInt(0)

  // Estimated payoff from the member's recent repayment pace (#743). Derived
  // purely client-side from the loan's balance and its repayment events —
  // shown only when there is at least one prior repayment to average over.
  const repaymentTimes = loanTimeline
    .filter((ev) => ev.symbol === 'loan_rpy')
    .map((ev) => new Date(ev.created_at).getTime() / 1000)
  const payoffDate =
    realLoan?.status === 'Active' && realLoan.amountRepaid > BigInt(0)
      ? estimatePayoffDate({
          outstanding,
          totalRepaid: realLoan.amountRepaid,
          repaymentTimes,
          startTime: realLoan.startTime,
          now: now !== null ? Math.floor(now / 1000) : Math.floor(Date.now() / 1000),
        })
      : null

  const votingProgress = calculatePercentage(
    proposal.votesFor,
    proposal.votesFor + proposal.votesAgainst
  )
  const totalVotes = proposal.votesFor + proposal.votesAgainst
  // Approximates participation against active member headcount (vote
  // weight can exceed 1/member via staking bonuses, so this can overshoot
  // 100% for a heavily-staked electorate — clamped below for the bar width).
  const quorumProgress = calculatePercentage(totalVotes, activeMembers)

  return (
    <>
      <PageHeader
        title={`Loan Proposal #${proposal.id}`}
        actions={
          <div
            className={`rounded-full border px-3 py-1 text-sm font-medium ${getStatusColor(proposal.status)}`}
          >
            <div className="flex items-center space-x-1">
              {getStatusIcon(proposal.status)}
              <span>
                {PROPOSAL_STATUS_LABELS[proposal.status as keyof typeof PROPOSAL_STATUS_LABELS]}
              </span>
            </div>
          </div>
        }
      />
      <div>
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          {/* Main Content */}
          <div className="space-y-6 lg:col-span-2">
            {/* Loan Overview */}
            <Card>
              <CardHeader>
                <CardTitle>Loan Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <div className="rounded-lg bg-blue-50 p-4 text-center dark:bg-blue-950/30">
                    <CurrencyDollarIcon className="mx-auto mb-2 h-8 w-8 text-blue-600 dark:text-blue-400" />
                    <p className="text-muted-foreground text-sm">Amount</p>
                    <p className="text-foreground text-xl font-bold">
                      {formatToken(proposal.amount)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-purple-50 p-4 text-center dark:bg-purple-950/30">
                    <ChartBarIcon className="mx-auto mb-2 h-8 w-8 text-purple-600 dark:text-purple-400" />
                    <p className="text-muted-foreground text-sm">Interest Rate</p>
                    <p className="text-foreground text-xl font-bold">
                      {(proposal.interestRate / 100).toFixed(2)}%
                    </p>
                  </div>
                  <div className="rounded-lg bg-green-50 p-4 text-center dark:bg-green-950/30">
                    <HandThumbUpIcon className="mx-auto mb-2 h-8 w-8 text-green-600 dark:text-green-400" />
                    <p className="text-muted-foreground text-sm">Votes For</p>
                    <p className="text-xl font-bold text-green-600 dark:text-green-400">
                      {proposal.votesFor}
                    </p>
                  </div>
                  <div className="rounded-lg bg-red-50 p-4 text-center dark:bg-red-950/30">
                    <HandThumbDownIcon className="mx-auto mb-2 h-8 w-8 text-red-600 dark:text-red-400" />
                    <p className="text-muted-foreground text-sm">Votes Against</p>
                    <p className="text-xl font-bold text-red-600 dark:text-red-400">
                      {proposal.votesAgainst}
                    </p>
                  </div>
                </div>

                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">Borrower</span>
                  <AddressLink
                    address={proposal.borrower}
                    className="text-foreground font-medium"
                  />
                </div>

                {/* Voting Progress */}
                {proposal.status === 2 && (
                  <div className="space-y-4">
                    <div>
                      <div className="text-muted-foreground mb-2 flex justify-between text-sm">
                        <span>Approval Progress</span>
                        <span>{votingProgress}% in favor</span>
                      </div>
                      <div className="bg-muted h-3 w-full rounded-full">
                        <div
                          className="h-3 rounded-full bg-green-500 transition-all"
                          style={{ width: `${votingProgress}%` }}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="text-muted-foreground mb-2 flex justify-between text-sm">
                        <span>Quorum Progress</span>
                        <span>{quorumProgress}% participation</span>
                      </div>
                      <div className="bg-muted h-2 w-full rounded-full">
                        <div
                          className="h-2 rounded-full bg-blue-500 transition-all"
                          style={{ width: `${Math.min(quorumProgress, 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="text-muted-foreground flex items-center justify-between text-sm">
                      <span>
                        Voting ends in:{' '}
                        {now === null
                          ? '…'
                          : `${Math.ceil((proposal.votingEndTime - Math.floor(now / 1000)) / 86400)} days`}
                      </span>
                      <span>Total votes: {totalVotes}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Edit Loan Proposal */}
            {isBorrower() && isInEditingPhase() && (
              <Card className="border-blue-200 dark:border-blue-900">
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        Edit Loan Amount
                        <Badge variant="secondary" className="text-xs">
                          {getEditingTimeLeft()}
                        </Badge>
                      </CardTitle>
                      <CardDescription>
                        You can edit your loan amount during the editing period
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {!isEditMode ? (
                    <div className="space-y-3">
                      <div className="bg-muted/40 rounded-lg border p-4">
                        <p className="text-muted-foreground mb-1 text-sm">
                          Current requested amount
                        </p>
                        <p className="text-foreground text-2xl font-bold">
                          {formatToken(proposal.amount)}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => {
                            setIsEditMode(true)
                            setEditAmount(formatToken(proposal.amount, { displayDecimals: 7 }))
                          }}
                          className="flex-1"
                          disabled={isPaused}
                        >
                          Edit Amount
                        </Button>
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button
                              variant="outline"
                              className="flex-1 border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30"
                              disabled={isPaused}
                            >
                              Cancel Proposal
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>Cancel loan proposal?</DialogTitle>
                              <DialogDescription>
                                This will permanently cancel Loan Proposal #{loanId}. It cannot be
                                undone. You will need to submit a new proposal if you still need a
                                loan.
                              </DialogDescription>
                            </DialogHeader>
                            <DialogFooter>
                              <DialogClose asChild>
                                <Button variant="outline">Keep proposal</Button>
                              </DialogClose>
                              <DialogClose asChild>
                                <Button
                                  variant="destructive"
                                  onClick={handleCancelProposal}
                                  disabled={isCancelling}
                                >
                                  {isCancelling ? 'Cancelling…' : 'Yes, cancel it'}
                                </Button>
                              </DialogClose>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="space-y-2">
                        <label
                          htmlFor="edit-amount"
                          className="text-foreground block text-sm font-medium"
                        >
                          New loan amount
                        </label>
                        <input
                          id="edit-amount"
                          type="text"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={editAmount}
                          onChange={(e) => {
                            setEditAmount(e.target.value)
                            if (editError) setEditError(null)
                          }}
                          className="border-input focus:border-primary-500 focus:ring-primary-500/20 w-full rounded-lg border px-3 py-2 text-sm transition-colors focus:ring-2 focus:outline-none"
                        />
                        {editError && (
                          <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                            {editError}
                          </p>
                        )}
                      </div>
                      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 dark:border-amber-900/40 dark:bg-amber-950/20 dark:text-amber-300">
                        <p className="mb-1 font-medium">Note</p>
                        <p className="text-xs">
                          Editing resets the proposal. You can only edit during the editing period.
                          After the editing period ends, the proposal moves to voting.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          onClick={() => {
                            setIsEditMode(false)
                            setEditAmount('')
                            setEditError(null)
                          }}
                          disabled={isEditing}
                          className="flex-1"
                        >
                          Cancel
                        </Button>
                        <Button
                          onClick={handleEditSubmit}
                          disabled={isEditing || isPaused}
                          className="flex-1"
                        >
                          {isEditing ? 'Updating...' : 'Update Amount'}
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {isBorrower() && isInEditingPhase() && (
              <Card className="border-amber-200 dark:border-amber-900">
                <CardHeader>
                  <CardTitle>Cancel Loan Proposal</CardTitle>
                  <CardDescription>
                    Withdraw this proposal during the editing period. This cannot be undone.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    variant="outline"
                    onClick={handleCancelProposalWithConfirm}
                    disabled={isCancelling || isPaused}
                    className="border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30"
                  >
                    {isCancelling ? 'Cancelling…' : 'Cancel Proposal'}
                  </Button>
                </CardContent>
              </Card>
            )}

            <ProposalTimeline
              kind="loan"
              id={loanId}
              isPrivate={proposal.isPrivate}
              fallbackDates={{
                created: proposal.creationTime,
                votingStart: proposal.votingStartTime,
                votingEnd: proposal.votingEndTime,
              }}
            />

            <DocumentHistory kind="loan" proposalId={loanId} />

            {/* Voting Actions */}
            {canVote() && (
              <Card>
                <CardHeader>
                  <CardTitle>Cast Your Vote</CardTitle>
                  <CardDescription>
                    As a DAO member, you can vote on this loan proposal
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex space-x-4">
                    <Button
                      onClick={() => handleVote(true)}
                      disabled={isVoting || isPaused}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      <HandThumbUpIcon className="mr-2 h-4 w-4" />
                      {isVoting ? 'Voting...' : 'Vote For'}
                    </Button>
                    <Button
                      onClick={() => handleVote(false)}
                      disabled={isVoting || isPaused}
                      variant="outline"
                      className="flex-1 border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                      <HandThumbDownIcon className="mr-2 h-4 w-4" />
                      {isVoting ? 'Voting...' : 'Vote Against'}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {alreadyVoted && (
              <Card>
                <CardContent className="flex items-center gap-3 p-6">
                  <CheckCircleIcon className="h-6 w-6 shrink-0 text-green-500 dark:text-green-400" />
                  <p className="text-muted-foreground text-sm">
                    You&apos;ve already voted on this proposal. A member can only vote once, so the
                    controls are disabled.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Approved by vote but the treasury can't cover it yet */}
            {proposal.status === PROPOSAL_STATUS_AWAITING_FUNDS && (
              <Card role="status" className="border-amber-300 dark:border-amber-900">
                <CardHeader>
                  <CardTitle>Approved — awaiting treasury funds</CardTitle>
                  <CardDescription>
                    Members voted to approve this loan. Any member can disburse it once the treasury
                    can cover the amount. Terms are re-quoted at disbursement, so the interest rate
                    may differ from the one shown above.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {disburseDisabledReason() && (
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                      {disburseDisabledReason()}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3">
                    {userData.isMember && (
                      <Button
                        onClick={handleFundNow}
                        disabled={isFunding || !!disburseDisabledReason()}
                        title={disburseDisabledReason() ?? undefined}
                      >
                        {isFunding ? 'Funding…' : 'Disburse loan'}
                      </Button>
                    )}
                    <Button asChild variant="outline">
                      <Link href="/treasury">Go to Treasury</Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Real disbursed-loan status, once approved */}
            {proposal.status === 3 && (
              <Card>
                <CardHeader>
                  <CardTitle>Loan Status</CardTitle>
                  <CardDescription>
                    The disbursed loan&apos;s real on-chain state — separate from the proposal
                    above, which only tracked the vote.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {loanLoading || !realLoan ? (
                    <div className="skeleton h-24 w-full rounded-lg" />
                  ) : (
                    <>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground text-sm">Status</span>
                        <span
                          className={`rounded-full border px-3 py-1 text-sm font-medium ${loanStatusClass(realLoan.status)}`}
                        >
                          {realLoan.status}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">Principal</p>
                          <p className="text-foreground font-medium">
                            {formatToken(realLoan.principal)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Total Repayment</p>
                          <p className="text-foreground font-medium">
                            {formatToken(realLoan.totalRepayment)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Repaid So Far</p>
                          <p className="text-foreground font-medium">
                            {formatToken(realLoan.amountRepaid)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Due</p>
                          <p
                            className={`font-medium ${isOverdue ? 'text-red-600 dark:text-red-400' : 'text-foreground'}`}
                          >
                            {formatDate(realLoan.dueTime)}
                          </p>
                        </div>
                      </div>

                      {payoffDate && (
                        <div className="border-border space-y-1 border-t pt-4 text-sm">
                          <div className="flex items-center justify-between">
                            <span className="text-muted-foreground">Estimated payoff date</span>
                            <span className="text-foreground font-medium">
                              {formatDate(payoffDate.getTime() / 1000)}
                            </span>
                          </div>
                          <p className="text-muted-foreground text-xs">
                            Estimate only — based on your recent repayment pace, not a guarantee.
                          </p>
                        </div>
                      )}

                      {isOverdue && (
                        <div className="border-border border-t pt-4">
                          <div className="mb-3 flex items-start gap-2">
                            <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-red-500 dark:text-red-400" />
                            <p className="text-foreground text-sm">
                              This loan is past its due date. Anyone can mark it defaulted, which
                              slashes a policy-defined share of the borrower&apos;s treasury claim.
                            </p>
                          </div>
                          <Button
                            onClick={handleMarkDefaulted}
                            disabled={isMarkingDefaulted || isPaused}
                            variant="outline"
                            className="w-full border-red-300 text-red-600 hover:bg-red-50 dark:border-red-800 dark:text-red-400 dark:hover:bg-red-950/30"
                          >
                            {isMarkingDefaulted ? 'Processing...' : 'Mark as Defaulted'}
                          </Button>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Loan Repayment for Borrower */}
            {isBorrower() && realLoan?.status === 'Active' && (
              <Card>
                <CardHeader>
                  <CardTitle>Loan Repayment</CardTitle>
                  <CardDescription>
                    Enter an amount up to the outstanding balance. Interest is paid first, then
                    principal — the interest portion is distributed to active members as yield
                    immediately.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="bg-muted flex items-center justify-between rounded-lg p-3">
                    <span className="text-muted-foreground text-sm">Outstanding balance</span>
                    <span className="text-foreground text-lg font-semibold">
                      {formatToken(outstanding)}
                    </span>
                  </div>
                  <div className="space-y-2">
                    <label
                      htmlFor="repay-amount"
                      className="text-foreground block text-sm font-medium"
                    >
                      Repayment amount
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="repay-amount"
                        type="text"
                        inputMode="decimal"
                        placeholder="0.00"
                        value={repayAmount}
                        onChange={(e) => {
                          setRepayAmount(e.target.value)
                          if (repayError) setRepayError(null)
                        }}
                        className="border-input focus:border-primary-500 focus:ring-primary-500/20 flex-1 rounded-lg border px-3 py-2 text-sm transition-colors focus:ring-2 focus:outline-none"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setRepayAmount(formatToken(outstanding, { displayDecimals: 7 }))
                          setRepayError(null)
                        }}
                      >
                        Max
                      </Button>
                    </div>
                    {repayError && (
                      <p className="text-sm text-red-600 dark:text-red-400" role="alert">
                        {repayError}
                      </p>
                    )}
                  </div>
                  {isRepayAmountValidForSplit && parsedRepayAmountForSplit !== null && (
                    <div className="border-border space-y-2 rounded-lg border bg-blue-50/50 p-3 dark:bg-blue-950/20">
                      <p className="text-foreground text-sm font-medium">
                        Estimated split (interest first)
                      </p>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Interest</span>
                        <span className="text-foreground font-medium">
                          {formatToken(interestPortion)}
                        </span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Principal</span>
                        <span className="text-foreground font-medium">
                          {formatToken(principalPortion)}
                        </span>
                      </div>
                      <p className="text-muted-foreground text-xs">
                        Estimate — exact split is computed on-chain.
                      </p>
                      <div className="border-border flex justify-between border-t pt-2 text-sm">
                        <span className="text-muted-foreground">Remaining balance after</span>
                        <span className="text-foreground font-medium">
                          {formatToken(outstanding - parsedRepayAmountForSplit)}
                        </span>
                      </div>
                    </div>
                  )}
                  <Button onClick={handleRepayment} disabled={isRepaying} className="w-full">
                    {isRepaying
                      ? 'Processing...'
                      : parsedRepayAmountForSplit === outstanding
                        ? 'Repay Full Outstanding Balance'
                        : 'Repay'}
                  </Button>
                </CardContent>
              </Card>
            )}

            {/* Supporting document (on-chain content hash) */}
            <Card>
              <CardHeader>
                <CardTitle>Supporting Document</CardTitle>
                <CardDescription>
                  A content hash (e.g. an IPFS CID) anchoring an off-chain document to this
                  proposal.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {documentCid ? (
                  <div className="border-border flex items-center justify-between gap-3 rounded-lg border p-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <DocumentTextIcon className="text-primary-600 h-8 w-8 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-foreground font-medium">Attached document</p>
                        <p className="text-muted-foreground truncate font-mono text-xs">
                          {documentCid}
                        </p>
                      </div>
                    </div>
                    {IPFS_GATEWAY && (
                      <a
                        href={`${IPFS_GATEWAY}${documentCid}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Button variant="outline" size="sm">
                          <EyeIcon className="mr-2 h-4 w-4" />
                          View
                        </Button>
                      </a>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-muted-foreground text-sm">No document attached yet.</p>
                    {userData.isMember && (
                      <div className="flex gap-2">
                        <div className="flex-1 space-y-1">
                          <input
                            type="text"
                            value={cidInput}
                            onChange={(e) => setCidInput(e.target.value)}
                            placeholder="IPFS CID or content hash…"
                            spellCheck={false}
                            aria-invalid={cidInput.trim().length > 0 && !isCidValid}
                            className={`w-full rounded-lg border px-3 py-2 font-mono text-sm transition-colors focus:ring-2 focus:outline-none ${
                              cidInput.trim().length > 0 && !isCidValid
                                ? 'border-destructive focus:border-destructive focus:ring-destructive/20'
                                : 'border-input focus:border-primary-500 focus:ring-primary-500/20'
                            }`}
                          />
                          {cidInput.trim().length > 0 && !isCidValid && (
                            <p className="text-destructive text-xs">
                              Must be a valid CIDv0 (Qm…) or CIDv1 (b…) IPFS content identifier
                            </p>
                          )}
                        </div>
                        <Button
                          size="sm"
                          disabled={attaching || !isCidValid || isPaused}
                          onClick={async () => {
                            try {
                              await attach('Loan', loanId, cidInput)
                              setCidInput('')
                              refetchDocument()
                            } catch {
                              /* toast handled in hook */
                            }
                          }}
                        >
                          Attach
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>

            <ProposalTimeline
              kind="loan"
              id={loanId}
              isPrivate={proposal.isPrivate}
              fallbackDates={{
                created: proposal.creationTime,
                votingStart: proposal.votingStartTime,
                votingEnd: proposal.votingEndTime,
              }}
            />

            <DocumentHistory kind="loan" proposalId={loanId} />
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            {/* Proposal Timeline */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <CalendarIcon className="mr-2 h-5 w-5" />
                  Timeline
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Created</span>
                  <span className="font-medium">{formatDate(proposal.creationTime)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Editing Ended</span>
                  <span className="font-medium">{formatDate(proposal.votingStartTime)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Voting Ends</span>
                  <span className="font-medium">{formatDate(proposal.votingEndTime)}</span>
                </div>
                {realLoan && (
                  <>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Disbursed</span>
                      <span className="font-medium">{formatDate(realLoan.startTime)}</span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">Due</span>
                      <span
                        className={`font-medium ${isOverdue ? 'text-red-600 dark:text-red-400' : ''}`}
                      >
                        {formatDate(realLoan.dueTime)}
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </>
  )
}
