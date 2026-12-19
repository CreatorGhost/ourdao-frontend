import type { Metadata } from 'next'
import { ComponentCatalogue } from './catalogue'

export const metadata: Metadata = { title: 'UI component catalogue', robots: { index: false } }

// The catalogue renders fixed sample rows and reads no connected-account data.
export default function ComponentCataloguePage() {
  return <ComponentCatalogue />
}
