import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'

/**
 * Rendered for ids that can never name a treasury proposal (`notFound()` from
 * the detail page). Numeric ids that simply have no proposal keep the page's
 * own "Treasury Proposal Not Found" card, which can offer a retry.
 */
export default function TreasuryProposalNotFound() {
  return (
    <div className="space-y-6">
      <Link
        href="/treasury"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-2 text-sm"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Treasury
      </Link>
      <div className="border-border bg-card text-card-foreground mx-auto w-full max-w-md rounded-xl border p-8 text-center shadow-sm">
        <h1 className="text-foreground text-lg font-semibold">Treasury proposal not found</h1>
        <p className="text-muted-foreground mt-2 text-sm">
          This treasury proposal doesn&apos;t exist, or the link is no longer valid.
        </p>
        <div className="mt-5 flex justify-center">
          <Button asChild>
            <Link href="/treasury">Return to Treasury</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}
