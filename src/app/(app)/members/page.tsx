'use client'

import { useState, useMemo } from 'react'
import Link from 'next/link'
import { UsersRound, ChevronRight, Download, Search } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/PageHeader'
import { LoadError } from '@/components/LoadError'
import { VirtualizedList } from '@/components/ui/virtualized-list'
import { useAnnounceLoad } from '@/lib/useAnnounceLoad'
import { useMembers, useUserData } from '@/hooks/useDAO'
import type { BackendMember } from '@/lib/backend'
import { downloadMembersCsv } from '@/lib/members-csv'
import { formatToken } from '@/lib/utils'
import { formatStellarAddress } from '@/lib/stellar'

/** How many members the directory asks for per page. The backend's
 *  `/api/members` is a plain `LIMIT`, so "more" grows the page rather than
 *  walking a cursor. */
const PAGE_SIZE = 50

function MemberRow({ member }: { member: BackendMember }) {
  const name = member.name ?? formatStellarAddress(member.address)
  return (
    <Link
      href={`/members/${encodeURIComponent(member.address)}`}
      className="border-border hover:bg-accent flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors"
    >
        <div className="flex min-w-0 items-center gap-3">
          <div className="bg-primary/10 text-primary-600 flex h-10 w-10 shrink-0 items-center justify-center rounded-full">
            <UsersRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-foreground truncate text-sm font-medium">{name}</span>
              {member.has_active_loan && (
                <Badge variant="outline" className="shrink-0">
                  Active loan
                </Badge>
              )}
            </div>
            <span className="text-muted-foreground block truncate font-mono text-xs">
              {member.address}
            </span>
          </div>
        </div>
        <div className="hidden shrink-0 items-center gap-6 text-sm sm:flex">
          <div className="text-right">
            <p className="text-muted-foreground text-xs">Joined</p>
            <p className="text-foreground font-medium">
              {member.joined_ledger != null ? `#${member.joined_ledger}` : '—'}
            </p>
          </div>
          <div className="text-right">
            <p className="text-muted-foreground text-xs">Staked</p>
            <p className="text-foreground font-medium">{formatToken(member.stake)}</p>
          </div>
          <ChevronRight className="text-muted-foreground h-4 w-4" aria-hidden="true" />
        </div>
      </Link>
  )
}

export default function MembersPage() {
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [searchQuery, setSearchQuery] = useState('')
  const { members, isLoading, isError, refetch } = useMembers(limit)
  const { isAdmin } = useUserData()
  useAnnounceLoad('Members', isLoading, isError)

  // Filter members by address or display name
  const filteredMembers = useMemo(() => {
    if (!searchQuery.trim()) return members
    
    const query = searchQuery.toLowerCase().trim()
    return members.filter((member) => {
      const matchesAddress = member.address.toLowerCase().includes(query)
      const matchesName = member.name?.toLowerCase().includes(query) ?? false
      return matchesAddress || matchesName
    })
  }, [members, searchQuery])

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members"
        subtitle="Active members of the DAO — addresses, join ledgers and stakes."
        actions={
          isAdmin && members.length > 0 ? (
            <Button variant="outline" size="sm" onClick={() => downloadMembersCsv(members)}>
              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
              Export CSV
            </Button>
          ) : undefined
        }
      />

      {/* Membership is public on-chain already; say so rather than implying this
          page newly exposes it. */}
      <Card className="border border-amber-200 bg-amber-50 dark:border-amber-900 dark:bg-amber-950/30">
        <CardContent className="flex items-start gap-3 p-4">
          <UsersRound
            className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="text-sm text-amber-800 dark:text-amber-300">
            Membership is public: addresses, join ledgers and stakes are already visible on-chain.
            This directory makes them browsable, not newly public.
          </p>
        </CardContent>
      </Card>

      {/* Search Box */}
      {!isLoading && !isError && members.length > 0 && (
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3">
            <Search className="text-muted-foreground h-5 w-5" aria-hidden="true" />
          </div>
          <input
            type="text"
            placeholder="Search by address or display name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="border-input focus:ring-primary-500 focus:border-primary-500 w-full rounded-md border py-2 pl-10 pr-3 focus:outline-none focus:ring-2"
            aria-label="Search members"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-muted-foreground hover:text-foreground absolute inset-y-0 right-0 flex items-center pr-3"
              aria-label="Clear search"
            >
              <span className="text-sm">Clear</span>
            </button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="skeleton h-20 rounded-lg" />
          ))}
        </div>
      ) : isError && members.length === 0 ? (
        <LoadError what="the member directory" onRetry={refetch} />
      ) : members.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <UsersRound
              className="text-muted-foreground mx-auto mb-4 h-12 w-12"
              aria-hidden="true"
            />
            <h3 className="text-foreground mb-2 text-lg font-medium">No members yet</h3>
            <p className="text-muted-foreground">
              When members join the DAO they will appear here.
            </p>
          </CardContent>
        </Card>
      ) : filteredMembers.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Search className="text-muted-foreground mx-auto mb-4 h-12 w-12" aria-hidden="true" />
            <h3 className="text-foreground mb-2 text-lg font-medium">No members found</h3>
            <p className="text-muted-foreground">
              No members match &quot;{searchQuery}&quot;. Try a different search term.
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <VirtualizedList
            items={filteredMembers}
            keyExtractor={(member) => member.address}
            threshold={50}
            itemHeight={88}
            maxHeight="70vh"
            className="space-y-3"
            listAriaLabel="Active members"
            renderItem={(member) => <MemberRow member={member} />}
          />
          {/* Only offer more when the current page filled up — otherwise the
              directory is already showing everything the backend has. */}
          {!searchQuery && members.length >= limit && (
            <div className="flex justify-center">
              <Button variant="outline" onClick={() => setLimit((n) => n + PAGE_SIZE)}>
                Show more members
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
