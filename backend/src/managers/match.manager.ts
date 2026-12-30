import loc from '@common/locale/locales'
import {
  type CreateMatchRequest,
  type EditMatchRequest,
  type Match,
} from '@common/models/match'
import type { TournamentDetails } from '@common/models/tournament'
import MatchSource from '../../database/sources/match.source'
import TournamentSource from '../../database/sources/tournament.source'
import { broadcast } from '../server'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import RatingManager from './rating.manager'
import ResultManager from './result.manager'
import { seatWinner, swappedManualTimes } from './tournament/tournament'
import TournamentManager from './tournament/tournament.manager'
import { validated } from './validated'
import WebhookManager from './webhook.manager'

export default class MatchManager {
  private static validateMatchState(
    request: CreateMatchRequest | EditMatchRequest,
    match?: Match
  ) {
    const user1 = request.user1 === undefined ? match?.user1 : request.user1
    const user2 = request.user2 === undefined ? match?.user2 : request.user2
    const winner = request.winner === undefined ? match?.winner : request.winner
    const status = request.status ?? match?.status

    if (status !== 'completed' && winner) {
      throw new Error(loc.no.match.error.planned_winner)
    }

    if (user1 && user2 && user1 === user2) {
      throw new Error(loc.no.match.error.same_user)
    }

    if (winner && winner !== user1 && winner !== user2) {
      throw new Error(loc.no.match.error.invalid_winner)
    }
  }

  static settleWebhookResult(
    request: EditMatchRequest,
    match: Match
  ): EditMatchRequest {
    const isDecided = request.status === 'completed' || !!request.winner
    if (!isDecided || !match.webhookCapture) return request
    const {
      user1 = match.user1,
      user2 = match.user2,
      user1DurationMs = match.user1DurationMs,
      user2DurationMs = match.user2DurationMs,
      winner = match.winner,
    } = request
    const unfinished = WebhookManager.unfinishedTimes(match.webhookCapture)
    // A stored time can be a checkpoint time.
    const [first, second] = [user1DurationMs, user2DurationMs].map(
      (duration, seat) =>
        duration !== null && unfinished[seat].includes(duration)
          ? null
          : duration
    )
    const result = {
      ...request,
      user1DurationMs: first,
      user2DurationMs: second,
    }
    if (winner)
      return { ...result, duration: winner === user1 ? first : second }
    if (first !== null && (second === null || first < second))
      return { ...result, winner: user1, duration: first }
    if (second !== null && (first === null || second < first))
      return { ...result, winner: user2, duration: second }
    return { ...result, winner: null, duration: null }
  }

  public static loadMatches(tournaments: TournamentDetails[]): Match[] {
    return TournamentManager.enrich(
      TournamentSource.visibleMatches(MatchSource.getAll()),
      tournaments
    )
  }

  public static async getAllMatches(): Promise<Match[]> {
    return Promise.resolve(
      MatchManager.loadMatches(TournamentManager.getAllTournaments())
    )
  }

  static findVisible(id: string): Match | undefined {
    const row = MatchSource.findById(id)
    if (!row || row.deletedAt) return undefined
    const tournament = row.session
      ? TournamentManager.getDetails(row.session)
      : null
    return TournamentManager.enrich(
      TournamentSource.visibleMatches([row]),
      tournament ? [tournament] : []
    ).at(0)
  }

  static onCreateMatch = validated('create_match', async (socket, request) => {
    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    MatchManager.validateMatchState(request)

    MatchSource.create(request)

    console.debug(new Date().toISOString(), socket.id, 'Created match')

    RatingManager.recalculate()
    const results = ResultManager.load()
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return { success: true }
  })

  static onEditMatch = validated('edit_match', async (socket, request) => {
    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    const preImageMatch = MatchSource.findById(request.id)

    if (!preImageMatch || preImageMatch.deletedAt) {
      throw new Error(loc.no.error.messages.not_in_db(request.id))
    }

    request = MatchManager.settleWebhookResult(request, preImageMatch)
    if (TournamentManager.editMatch(request)) {
      RatingManager.recalculate()
      const results = ResultManager.load()
      broadcast('all_rankings', RatingManager.onGetRatings())
      AchievementManager.publish(results)
      ChugTimeManager.publish(results)
      broadcast('all_matches', results.matches)
      broadcast('all_time_entries', results.timeEntries)
      TournamentManager.publish(socket.id, results.tournaments)
      return { success: true }
    }
    MatchManager.validateMatchState(request, preImageMatch)

    const { id, ...changes } = request
    const reset = request.status === 'planned' && !!preImageMatch.webhookCapture
    MatchSource.update(
      id,
      reset
        ? {
            ...changes,
            duration: null,
            webhookCapture: null,
            user1DurationMs: null,
            user2DurationMs: null,
            user1ChugDurationMs: null,
            user2ChugDurationMs: null,
          }
        : changes
    )

    console.debug(new Date().toISOString(), socket.id, 'Updated match', id)

    RatingManager.recalculate()
    const results = ResultManager.load()
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return { success: true }
  })

  static onSwapMatchSeats = validated(
    'swap_match_seats',
    async (socket, request) => {
      await AuthManager.checkAuth(socket, ['admin', 'moderator'])

      const match = MatchSource.findById(request.id)
      if (!match || match.deletedAt) {
        throw new Error(loc.no.error.messages.not_in_db(request.id))
      }
      if (!match.user1 || !match.user2) {
        throw new Error(loc.no.match.error.swap_players)
      }

      if (!TournamentManager.swapSeats(match.id)) {
        MatchSource.update(match.id, {
          user1: match.user2,
          user2: match.user1,
          winner: seatWinner(match),
          ...swappedManualTimes(match),
        })
      }

      console.debug(
        new Date().toISOString(),
        socket.id,
        'Swapped seats',
        match.id
      )

      RatingManager.recalculate()
      const results = ResultManager.load()
      broadcast('all_matches', results.matches)
      broadcast('all_time_entries', results.timeEntries)
      broadcast('all_rankings', RatingManager.onGetRatings())
      AchievementManager.publish(results)
      ChugTimeManager.publish(results)
      TournamentManager.publish(socket.id, results.tournaments)

      return { success: true }
    }
  )

  static onDeleteMatch = validated('delete_match', async (socket, request) => {
    await MatchManager.onEditMatch(socket, {
      ...request,
      deletedAt: new Date(),
    })

    return {
      success: true,
    }
  })
}
