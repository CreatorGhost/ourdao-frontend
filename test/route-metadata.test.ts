import { describe, expect, it } from 'vitest'
import type { Metadata } from 'next'
import { metadata as governanceMetadata } from '../src/app/(app)/governance/layout'
import { metadata as treasuryMetadata } from '../src/app/(app)/treasury/layout'

function titleText(title: Metadata['title']): string | null {
  if (typeof title === 'string') return title
  if (title && typeof title === 'object' && 'default' in title) {
    return typeof title.default === 'string' ? title.default : null
  }
  return null
}

describe('route metadata', () => {
  it('gives governance and treasury distinct tab titles', () => {
    const governanceTitle = titleText(governanceMetadata.title)
    const treasuryTitle = titleText(treasuryMetadata.title)

    expect(governanceTitle).toBe('Governance')
    expect(treasuryTitle).toBe('Treasury')
    expect(governanceTitle).not.toBe(treasuryTitle)
  })

  it('gives governance and treasury distinct descriptions', () => {
    expect(governanceMetadata.description).toBeTruthy()
    expect(treasuryMetadata.description).toBeTruthy()
    expect(governanceMetadata.description).not.toBe(treasuryMetadata.description)
  })

  it('marks member-only governance and treasury pages as noindex', () => {
    expect(governanceMetadata.robots).toEqual({ index: false })
    expect(treasuryMetadata.robots).toEqual({ index: false })
  })
})
