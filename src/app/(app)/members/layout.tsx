import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: { default: 'Members', template: '%s · OurDAO' },
  description: 'Browse DAO members and view individual member profiles.',
  // Member-specific, wallet-gated content — nothing here is useful to a
  // search index.
  robots: { index: false },
}

export default function MembersLayout({ children }: { children: React.ReactNode }) {
  return children
}
