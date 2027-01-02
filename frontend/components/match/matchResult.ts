import type { Match } from '@common/models/match'
import {
  getChugBest,
  getLapBest,
  getWinnerDuration,
  type Bests,
} from '@common/utils/bests'

export function matchResult(match: Match, bests: Bests | undefined) {
  const { winner, track, status } = match
  const duration = getWinnerDuration(match, winner)
  const chugDurationMs =
    winner === match.user1
      ? match.user1ChugDurationMs
      : match.user2ChugDurationMs
  return {
    duration,
    chugDurationMs,
    lapBest: bests && getLapBest(bests, winner, track, duration, status),
    chugBest: bests && getChugBest(bests, winner, chugDurationMs, status),
  }
}
