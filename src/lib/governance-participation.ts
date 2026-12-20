// Pure participation math for the member profile (#747). No React, no I/O —
// callers pass already-fetched proposal/event rows and get a count + rate.

export interface ParticipationProposal {
  /** Unix seconds (or ms) when the proposal was created. */
  creationTime: number
}

export interface GovernanceParticipation {
  /** Proposals the member voted on (created after they joined). */
  voted: number
  /** Proposals created after the member joined. */
  total: number
  /** 0–100, or null when there are no proposals to divide by. */
  percent: number | null
}

const isAfterJoin = (creationTime: number, joinTime: number): boolean => {
  // creationTime is contract seconds; joinTime may arrive as ISO string
  // seconds or ms. Normalise both to ms before comparing.
  const createdMs = creationTime < 1e12 ? creationTime * 1000 : creationTime
  const joinedMs = joinTime < 1e12 ? joinTime * 1000 : joinTime
  // No join time known (0 / NaN): treat every proposal as in-range so the
  // profile still shows a rate rather than hiding the line.
  if (!Number.isFinite(joinedMs) || joinedMs <= 0) return true
  return createdMs >= joinedMs
}

/**
 * "voted on N of M proposals since joining" for the member profile.
 *
 * - `M` counts proposals created after the member joined.
 * - `N` counts those the member voted on (`votedIds`, a set of proposal ids).
 * - Division by zero (member joined before any proposals existed) yields
 *   `percent: null` rather than NaN/Infinity.
 */
export function computeGovernanceParticipation(
  proposals: readonly ParticipationProposal[],
  votedIds: ReadonlySet<number>,
  proposalIds: readonly number[],
  joinTime: number
): GovernanceParticipation {
  const inRange: number[] = []
  for (let i = 0; i < proposals.length; i++) {
    if (isAfterJoin(proposals[i].creationTime, joinTime)) {
      inRange.push(proposalIds[i] ?? i)
    }
  }
  const total = inRange.length
  let voted = 0
  for (const id of inRange) {
    if (votedIds.has(id)) voted++
  }
  const percent = total > 0 ? Math.round((voted / total) * 100) : null
  return { voted, total, percent }
}
