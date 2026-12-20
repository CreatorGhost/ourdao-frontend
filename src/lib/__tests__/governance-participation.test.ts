import { describe, expect, it } from 'vitest'
import { computeGovernanceParticipation } from '../governance-participation'

// #747 — participation rate for the member profile. Pure math; the page
// supplies proposal rows and the set of proposal ids the member voted on.

describe('computeGovernanceParticipation', () => {
  const join = 1_700_000_000 // unix seconds

  it('counts proposals created after the member joined', () => {
    const proposals = [
      { creationTime: join - 1000 }, // before join → excluded
      { creationTime: join + 10 },
      { creationTime: join + 20 },
    ]
    const result = computeGovernanceParticipation(proposals, new Set<number>(), [0, 1, 2], join)
    expect(result.total).toBe(2)
    expect(result.voted).toBe(0)
    expect(result.percent).toBe(0)
  })

  it('counts only post-join proposals the member voted on', () => {
    const proposals = [
      { creationTime: join + 10 },
      { creationTime: join + 20 },
      { creationTime: join + 30 },
    ]
    const result = computeGovernanceParticipation(proposals, new Set([1, 2]), [10, 11, 12], join)
    expect(result.voted).toBe(2)
    expect(result.total).toBe(3)
    expect(result.percent).toBe(67)
  })

  it('returns null percent when the member joined before any proposals existed', () => {
    const result = computeGovernanceParticipation([], new Set<number>(), [], join)
    expect(result).toEqual({ voted: 0, total: 0, percent: null })
  })

  it('returns null percent when every proposal predates the join', () => {
    const proposals = [{ creationTime: join - 5 }]
    const result = computeGovernanceParticipation(proposals, new Set([0]), [0], join)
    expect(result.total).toBe(0)
    expect(result.percent).toBeNull()
  })

  it('treats an unknown join time (0) as including every proposal', () => {
    const proposals = [{ creationTime: 1 }, { creationTime: 2 }]
    const result = computeGovernanceParticipation(proposals, new Set([0]), [0, 1], 0)
    expect(result.total).toBe(2)
    expect(result.voted).toBe(1)
    expect(result.percent).toBe(50)
  })

  it('accepts millisecond join timestamps', () => {
    const joinMs = join * 1000
    const proposals = [
      { creationTime: join - 1 },
      { creationTime: join + 1 },
    ]
    const result = computeGovernanceParticipation(proposals, new Set([1]), [0, 1], joinMs)
    expect(result.total).toBe(1)
    expect(result.voted).toBe(1)
    expect(result.percent).toBe(100)
  })
})
