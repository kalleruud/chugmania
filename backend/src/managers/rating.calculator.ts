import type { Match, MatchOdds } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { RATING_CONSTANTS } from '@common/utils/constants'
import { Glicko2, type Player } from 'glicko2'

const defaultPlayer = new Glicko2({
  rating: RATING_CONSTANTS.INITIAL_RATING,
}).makePlayer(RATING_CONSTANTS.INITIAL_RATING)

function decimalOdds(probability: number): number {
  return Math.round(100 / probability) / 100
}

export function toMatchOdds(user1Probability: number): MatchOdds {
  const odds = {
    user1: decimalOdds(user1Probability),
    user2: decimalOdds(1 - user1Probability),
  }
  if (user1Probability === 0.5 || odds.user1 !== odds.user2) return odds
  const underdog = user1Probability > 0.5 ? 'user2' : 'user1'
  odds[underdog] = Math.round(odds[underdog] * 100 + 1) / 100
  return odds
}

abstract class RatingCalculator {
  protected glicko2: Glicko2
  protected readonly players: Map<UserInfo['id'], Player>

  constructor() {
    this.glicko2 = new Glicko2({ rating: RATING_CONSTANTS.INITIAL_RATING })
    this.players = new Map()
  }

  public reset() {
    this.glicko2 = new Glicko2()
    this.players.clear()
  }

  // Returns all ratings in the calculator, sorted by rating.
  public getAllRatings(): Map<UserInfo['id'], number> {
    return new Map(
      Array.from(this.players.keys()).map(userId => [
        userId,
        this.getRating(userId),
      ])
    )
  }

  protected getPlayer(userId: UserInfo['id']): Player {
    let player = this.players.get(userId)
    if (player) return player

    player = this.glicko2.makePlayer(RATING_CONSTANTS.INITIAL_RATING)
    this.players.set(userId, player)
    return player
  }

  public getRating(userId: UserInfo['id']): number {
    const player = this.players.get(userId)
    if (!player) return 0
    return (
      player.getRating() - RATING_CONSTANTS.DEVIATION_PENALTY * player.getRd()
    )
  }

  public getOdds(
    user1: UserInfo['id'] | null,
    user2: UserInfo['id'] | null
  ): MatchOdds | null {
    if (!user1 || !user2) return null
    const probability = this.glicko2.predict(
      this.players.get(user1) ?? defaultPlayer,
      this.players.get(user2) ?? defaultPlayer
    )
    if (!Number.isFinite(probability)) return null
    const user1Probability = Math.min(
      Math.max(probability, RATING_CONSTANTS.MIN_WIN_PROBABILITY),
      1 - RATING_CONSTANTS.MIN_WIN_PROBABILITY
    )
    return toMatchOdds(user1Probability)
  }
}

export class MatchRatingCalculator extends RatingCalculator {
  public processMatches(matches: Match[]) {
    const matchEvents: Parameters<typeof this.glicko2.addMatch>[] = []

    for (const match of matches) {
      if (match.status !== 'completed') continue
      if (!match.user1 || !match.user2 || !match.winner) {
        console.warn(`Match is not completed, skipping (${match.id})`)
        continue
      }

      matchEvents.push([
        this.getPlayer(match.user1),
        this.getPlayer(match.user2),
        match.winner === match.user1 ? 1 : 0,
      ])
    }
    if (matchEvents.length === 0) return
    this.glicko2.updateRatings(matchEvents)
  }
}

export class TrackRatingCalculator extends RatingCalculator {
  public processTimeEntries(timeEntries: TimeEntry[]) {
    const entriesByTrack = new Map<Track['id'], TimeEntry[]>()
    for (const entry of timeEntries) {
      if (entry.status !== 'completed' || !entry.user || !entry.track) continue
      entriesByTrack.set(entry.track, [
        ...(entriesByTrack.get(entry.track) ?? []),
        entry,
      ])
    }

    for (const entries of entriesByTrack.values()) {
      const leaderboard = this.getLeaderboard(entries)
      const race = this.glicko2.makeRace(leaderboard)
      this.glicko2.updateRatings(race)
    }
  }

  // Returns a list of players sorted by lap time.
  // Players with the same lap time are grouped together.
  private getLeaderboard(entries: TimeEntry[]): Player[][] {
    const sortedEntries = entries.toSorted(
      (a, b) =>
        (a.duration ?? Number.MAX_SAFE_INTEGER) -
        (b.duration ?? Number.MAX_SAFE_INTEGER)
    )

    const leaderboard: Player[][] = []
    let lastDuration: number | undefined = undefined

    for (const entry of sortedEntries) {
      if (!entry.user) continue
      const player = this.getPlayer(entry.user)
      const duration = entry.duration ?? Number.MAX_SAFE_INTEGER

      if (lastDuration === duration) {
        leaderboard.at(-1)?.push(player)
      } else {
        lastDuration = duration
        leaderboard.push([player])
      }
    }

    return leaderboard
  }
}
