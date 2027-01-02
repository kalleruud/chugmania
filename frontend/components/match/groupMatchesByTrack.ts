import type { Match } from '@common/models/match'

export function groupMatchesByTrack(matches: Match[]) {
  const groups = new Map<Match['track'], Match[]>()
  for (const match of matches) {
    const group = groups.get(match.track)
    if (group) group.push(match)
    else groups.set(match.track, [match])
  }
  return Array.from(groups, ([track, matches]) => ({ track, matches }))
}
