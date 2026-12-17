import type { ReactNode } from 'react'

const INLINE_TOKEN_RE = /(\*\*[^*]+\*\*|\*[^*]+\*|_[^_]+_|`[^`]+`)/g

function renderInlineTokens(text: string): ReactNode[] {
  const parts = text.split(INLINE_TOKEN_RE)
  return parts.filter(Boolean).map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>
    }
    if (
      ((part.startsWith('*') && part.endsWith('*')) ||
        (part.startsWith('_') && part.endsWith('_'))) &&
      part.length > 2
    ) {
      return <em key={idx}>{part.slice(1, -1)}</em>
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={idx} className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
          {part.slice(1, -1)}
        </code>
      )
    }
    return part
  })
}

/**
 * Safely renders free-text proposal descriptions/titles with a minimal inline
 * formatting subset (**bold**, *italic*, _italic_, `code`, and leading `#`
 * heading prefixes) using React nodes only (no raw HTML injection).
 */
export function ProposalText({ text }: { text: string }) {
  const normalized = text.replace(/^#{1,6}\s+/, '')
  return <>{renderInlineTokens(normalized)}</>
}
