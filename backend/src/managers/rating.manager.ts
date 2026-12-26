import type { Match } from '@common/models/match'
import type { Ranking } from '@common/models/ranking'
import type { TimeEntry } from '@common/models/timeEntry'
import type { User } from '@common/models/user'
import { RATING_CONSTANTS } from '@common/utils/constants'
import MatchSource from '../../database/sources/match.source'
import SessionSource from '../../database/sources/session.source'
import TimeEntrySource from '../../database/sources/timeEntry.source'
import {
  MatchRatingCalculator,
  TrackRatingCalculator,
} from './rating.calculator'

export default class RatingManager {
  private static ratings = new Map<User['id'], Ranking>()

  static recalculate(): void {
    const matchCalculator = new MatchRatingCalculator()
    const trackCalculator = new TrackRatingCalculator()
    matchCalculator.reset()
    trackCalculator.reset()
    const recent: { matches: Match[]; entries: TimeEntry[] }[] = []
    function apply(period: (typeof recent)[number]) {
      matchCalculator.processMatches(period.matches)
      trackCalculator.processTimeEntries(period.entries)
    }
    const matchesBySession = RatingManager.groupBySession(
      MatchSource.getAllCompleted().filter(m => m.user1 && m.user2 && m.winner)
    )
    const entriesBySession = RatingManager.groupBySession(
      TimeEntrySource.getAllCompleted().filter(
        e => e.user && e.track && e.duration
      )
    )
    for (const { id } of SessionSource.getRatingSessionIds()) {
      const matches = matchesBySession.get(id) ?? []
      const entries = entriesBySession.get(id) ?? []
      if (!matches.length && !entries.length) continue
      recent.push({ matches, entries })
      if (recent.length > 3) {
        const earlier = recent.shift()
        if (earlier) apply(earlier)
      }
    }
    const previous = new Map(
      RatingManager.standings(matchCalculator, trackCalculator).map(
        (row, index) => [row.user, index + 1]
      )
    )
    recent.forEach(apply)
    const ranked = RatingManager.standings(matchCalculator, trackCalculator)
    RatingManager.ratings = new Map(
      ranked.map((row, index) => {
        const ranking = index + 1
        const before = previous.get(row.user)
        return [
          row.user,
          {
            ...row,
            ranking,
            recentChange: before === undefined ? null : before - ranking,
          },
        ]
      })
    )
  }

  private static groupBySession<T extends Match | TimeEntry>(rows: T[]) {
    const groups = new Map<T['session'], T[]>()
    for (const row of rows) {
      const group = groups.get(row.session)
      if (group) group.push(row)
      else groups.set(row.session, [row])
    }
    return groups
  }

  private static standings(
    matchCalculator: MatchRatingCalculator,
    trackCalculator: TrackRatingCalculator
  ) {
    const matchRatings = matchCalculator.getAllRatings()
    const trackRatings = trackCalculator.getAllRatings()
    const players = new Set([...matchRatings.keys(), ...trackRatings.keys()])
    return Array.from(players, user => {
      const matchRating =
        matchRatings.get(user) ?? RATING_CONSTANTS.NO_DATA_RATING
      const trackRating =
        trackRatings.get(user) ?? RATING_CONSTANTS.NO_DATA_RATING
      return {
        user,
        matchRating,
        trackRating,
        totalRating:
          matchRating * RATING_CONSTANTS.MATCH_WEIGHT +
          trackRating * (1 - RATING_CONSTANTS.MATCH_WEIGHT),
      }
    }).sort((a, b) => b.totalRating - a.totalRating)
  }

  static getUserRatings(userId: string): Ranking | undefined {
    return RatingManager.ratings.get(userId)
  }

  static onGetRatings(): Ranking[] {
    return Array.from(RatingManager.ratings.values()).sort(
      (a, b) => b.ranking - a.ranking
    )
  }
}
