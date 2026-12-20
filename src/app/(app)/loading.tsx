import { CardSkeleton } from '@/components/ui/skeleton'

/**
 * Fallback for the whole (app) group while a route's chunk or data is still
 * arriving. Per-segment loading.tsx files re-export this, so every route
 * shows the same skeleton instead of an empty content area (#752).
 */
export default function AppGroupLoading() {
  return (
    <div className="space-y-4" role="status" aria-label="Loading page">
      <CardSkeleton />
      <CardSkeleton />
    </div>
  )
}
