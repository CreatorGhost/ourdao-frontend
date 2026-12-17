import type { BackendMember } from '@/lib/backend'
import { formatStellarAddress } from '@/lib/stellar'
import { formatToken } from '@/lib/utils'

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/**
 * Serializes the visible member directory rows into CSV matching the columns
 * shown in `src/app/(app)/members/page.tsx`.
 */
export function buildMembersCsv(members: BackendMember[]): string {
  const header = ['Name', 'Address', 'Status', 'Joined Ledger', 'Staked']
  const rows = members.map((member) => {
    const name = member.name ?? formatStellarAddress(member.address)
    const status = member.has_active_loan ? 'Active loan' : 'Active'
    const joined = member.joined_ledger != null ? `#${member.joined_ledger}` : '—'
    const staked = formatToken(member.stake)
    return [name, member.address, status, joined, staked].map(escapeCsvCell).join(',')
  })
  return [header.join(','), ...rows].join('\n')
}

export function downloadMembersCsv(members: BackendMember[]): void {
  const csv = buildMembersCsv(members)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `ourdao-members-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
