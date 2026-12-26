import loc from '@common/locale/locales'
import {
  isCreateMatchRequest,
  isDeleteMatchRequest,
  isEditMatchRequest,
  isSwapMatchSeatsRequest,
  type CreateMatch,
  type CreateMatchRequest,
  type EditMatchRequest,
  type Match,
} from '@common/models/match'
import type { EventReq, EventRes } from '@common/models/socket.io'
import type { TournamentDetails } from '@common/models/tournament'
import MatchSource from '../../database/sources/match.source'
import TournamentSource from '../../database/sources/tournament.source'
import { broadcast, type TypedSocket } from '../server'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import RatingManager from './rating.manager'
import ResultManager from './result.manager'
import { seatWinner } from './tournament/tournament'
import TournamentManager from './tournament/tournament.manager'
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

  static inferWebhookResult(
    request: EditMatchRequest,
    match: Match
  ): EditMatchRequest {
    if (
      request.status === 'completed' &&
      match.webhookCapture &&
      !request.winner
    ) {
      const [finished1, finished2] = WebhookManager.finishers(
        match.webhookCapture
      )
      const stored1 = finished1 ? match.user1DurationMs : null
      const stored2 = finished2 ? match.user2DurationMs : null
      const first =
        request.user1DurationMs === undefined
          ? stored1
          : request.user1DurationMs
      const second =
        request.user2DurationMs === undefined
          ? stored2
          : request.user2DurationMs
      const user1 = request.user1 === undefined ? match.user1 : request.user1
      const user2 = request.user2 === undefined ? match.user2 : request.user2
      request = { ...request, winner: null, duration: null }
      if (first !== null && (second === null || first < second)) {
        request = { ...request, winner: user1, duration: first }
      } else if (second !== null && (first === null || second < first)) {
        request = { ...request, winner: user2, duration: second }
      }
    }
    return request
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

  public static getAllBySession = MatchSource.getAllBySession

  static async onCreateMatch(
    socket: TypedSocket,
    request: EventReq<'create_match'>
  ): Promise<EventRes<'create_match'>> {
    if (!isCreateMatchRequest(request)) {
      throw new Error(
        loc.no.error.messages.invalid_request('CreateMatchRequest')
      )
    }

    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    MatchManager.validateMatchState(request)

    const matchData: CreateMatch = {
      user1: request.user1,
      user2: request.user2,
      track: request.track,
      session: request.session,
      winner: request.winner,
      duration: request.duration,
      status: request.status,
      stage: request.stage,
      comment: request.comment,
      webhookCapture: request.webhookCapture,
      user1DurationMs: request.user1DurationMs,
      user2DurationMs: request.user2DurationMs,
      user1ChugDurationMs: request.user1ChugDurationMs,
      user2ChugDurationMs: request.user2ChugDurationMs,
    }
    MatchSource.create(matchData)

    console.debug(new Date().toISOString(), socket.id, 'Created match')

    RatingManager.recalculate()
    const results = ResultManager.load()
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return { success: true }
  }

  static async onEditMatch(
    socket: TypedSocket,
    request: EventReq<'edit_match'>
  ): Promise<EventRes<'edit_match'>> {
    if (!isEditMatchRequest(request)) {
      throw new Error(loc.no.error.messages.invalid_request('EditMatchRequest'))
    }

    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    const preImageMatch = MatchSource.findById(request.id)

    if (!preImageMatch || preImageMatch.deletedAt) {
      throw new Error(loc.no.error.messages.not_in_db(request.id))
    }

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
    request = MatchManager.inferWebhookResult(request, preImageMatch)
    MatchManager.validateMatchState(request, preImageMatch)

    const id = request.id
    const reset = request.status === 'planned' && !!preImageMatch.webhookCapture
    MatchSource.update(preImageMatch.id, {
      user1: request.user1,
      user2: request.user2,
      track: request.track,
      session: request.session,
      winner: request.winner,
      duration: reset ? null : request.duration,
      status: request.status,
      stage: request.stage,
      comment: request.comment,
      webhookCapture: reset ? null : undefined,
      user1DurationMs: reset ? null : request.user1DurationMs,
      user2DurationMs: reset ? null : request.user2DurationMs,
      user1ChugDurationMs: reset ? null : request.user1ChugDurationMs,
      user2ChugDurationMs: reset ? null : request.user2ChugDurationMs,
      deletedAt: request.deletedAt
        ? new Date(request.deletedAt)
        : request.deletedAt,
    })

    console.debug(new Date().toISOString(), socket.id, 'Updated match', id)

    RatingManager.recalculate()
    const results = ResultManager.load()
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return { success: true }
  }

  static async onSwapMatchSeats(
    socket: TypedSocket,
    request: EventReq<'swap_match_seats'>
  ): Promise<EventRes<'swap_match_seats'>> {
    if (!isSwapMatchSeatsRequest(request)) {
      throw new Error(
        loc.no.error.messages.invalid_request('SwapMatchSeatsRequest')
      )
    }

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

  static async onDeleteMatch(
    socket: TypedSocket,
    request: EventReq<'delete_match'>
  ): Promise<EventRes<'delete_match'>> {
    if (!isDeleteMatchRequest(request)) {
      throw new Error(
        loc.no.error.messages.invalid_request('DeleteMatchRequest')
      )
    }

    await MatchManager.onEditMatch(socket, {
      ...request,
      type: 'EditMatchRequest',
      deletedAt: new Date(),
    })

    return {
      success: true,
    }
  }
}
