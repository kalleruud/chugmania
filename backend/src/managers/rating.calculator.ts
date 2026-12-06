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
    const bestByTrack = new Map<Track['id'], Map<UserInfo['id'], number>>()
    for (const { status, user, track, duration } of timeEntries) {
      if (status !== 'completed' || !user || !track || !duration) continue
      const best = bestByTrack.get(track) ?? new Map<UserInfo['id'], number>()
      bestByTrack.set(track, best)
      best.set(user, Math.min(best.get(user) ?? duration, duration))
    }

    const matches: [Player, Player, number][] = []
    for (const best of bestByTrack.values()) {
      const field = Array.from(best).toSorted((a, b) => a[1] - b[1])
      field.forEach(([user, time], i) => {
        const player = this.getPlayer(user)
        for (const [opponent, other] of field.slice(i + 1))
          matches.push([
            player,
            this.getPlayer(opponent),
            time < other ? 1 : 0.5,
          ])
      })
    }
    if (bestByTrack.size === 0) return
    this.glicko2.updateRatings(matches)
  }
}
