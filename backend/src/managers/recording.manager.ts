import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import {
  isMoveRecordingRequest,
  isRecordingsRequest,
  type Recording,
  type RecordingHolder,
  type RecordingTarget,
  type RecordingTimes,
} from '@common/models/recording'
import type { EventReq, EventRes } from '@common/models/socket.io'
import MatchSource from '../../database/sources/match.source'
import TimeEntrySource from '../../database/sources/timeEntry.source'
import TournamentSource from '../../database/sources/tournament.source'
import TrackSource from '../../database/sources/track.source'
import TransactionSource from '../../database/sources/transaction.source'
import WebhookSource, {
  type WebhookCapture,
} from '../../database/sources/webhook.source'
import { broadcast, type TypedSocket } from '../server'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import MatchManager from './match.manager'
import RatingManager from './rating.manager'
import SessionManager from './session.manager'
import TimeEntryManager from './timeEntry.manager'
import TournamentManager from './tournament/tournament.manager'
import WebhookManager from './webhook.manager'
import WebhookPlanned from './webhook.planned'

type Result = {
  track: string | null
  times: RecordingTimes[]
}

function holderOf(capture: string): RecordingHolder | null {
  const entry = TimeEntrySource.findByCapture(capture)
  if (entry) return { kind: 'timeEntry', entry }
  const match = MatchSource.findByCapture(capture)
  return match ? { kind: 'match', entry: match } : null
}

function rowTimes(holder: RecordingHolder): RecordingTimes[] {
  if (holder.kind === 'timeEntry')
    return [
      {
        finishDurationMs: holder.entry.duration,
        chugDurationMs: holder.entry.chugDurationMs,
      },
    ]
  return [
    {
      finishDurationMs: holder.entry.user1DurationMs,
      chugDurationMs: holder.entry.user1ChugDurationMs,
    },
    {
      finishDurationMs: holder.entry.user2DurationMs,
      chugDurationMs: holder.entry.user2ChugDurationMs,
    },
  ]
}

function capturedTrack(capture: WebhookCapture): string | null {
  const start = WebhookManager.events(capture.id).find(e => e.type === 'start')
  if (start?.type !== 'start' || !start.map) return null
  return TrackSource.findByUid(capture.sourceGame, start.map.uid)?.id ?? null
}

function resultOf(
  capture: WebhookCapture,
  holder: RecordingHolder | null
): Result {
  if (holder)
    return {
      track: holder.entry.track ?? capturedTrack(capture),
      times: rowTimes(holder),
    }
  return {
    track: capturedTrack(capture),
    times: WebhookManager.derivedTimes(
      WebhookManager.events(capture.id),
      capture.totalPlayers
    ),
  }
}

function isTournamentMatch(holder: RecordingHolder): boolean {
  return (
    holder.kind === 'match' &&
    !!TournamentSource.findMatchTournament(holder.entry.id)
  )
}

function findTarget(target: RecordingTarget): RecordingHolder | null {
  if (target.kind === 'timeEntry') {
    const entry = TimeEntrySource.findById(target.id)
    return entry ? { kind: 'timeEntry', entry } : null
  }
  const entry = MatchSource.findById(target.id)
  return entry ? { kind: 'match', entry } : null
}

function attach(
  holder: RecordingHolder,
  capture: WebhookCapture,
  result: Result
): boolean {
  const status: EntryStatus = capture.endedAt ? 'draft' : 'in_progress'
  const track = result.track ?? holder.entry.track
  if (holder.kind === 'timeEntry')
    TimeEntrySource.update(holder.entry.id, {
      webhookCapture: capture.id,
      track,
      status,
      duration: result.times[0].finishDurationMs,
      chugDurationMs: result.times[0].chugDurationMs,
    })
  else
    MatchSource.update(holder.entry.id, {
      webhookCapture: capture.id,
      track,
      status,
      winner: null,
      duration: null,
      user1DurationMs: result.times[0].finishDurationMs,
      user2DurationMs: result.times[1].finishDurationMs,
      user1ChugDurationMs: result.times[0].chugDurationMs,
      user2ChugDurationMs: result.times[1].chugDurationMs,
    })
  if (holder.entry.deletedAt || !track) return false
  const completed = WebhookPlanned.complete(
    capture,
    track,
    WebhookManager.events(capture.id),
    true
  )
  return completed?.signupChanged ?? false
}

function detach(holder: RecordingHolder): void {
  if (holder.kind === 'timeEntry')
    TimeEntrySource.update(holder.entry.id, { webhookCapture: null })
  else MatchSource.update(holder.entry.id, { webhookCapture: null })
}

function release(holder: RecordingHolder): void {
  if (holder.entry.deletedAt) return detach(holder)
  if (isTournamentMatch(holder)) {
    TournamentManager.editMatch({
      type: 'EditMatchRequest',
      id: holder.entry.id,
      status: 'planned',
      winner: null,
    })
    return
  }
  if (holder.kind === 'timeEntry' && holder.entry.tieBreaker) {
    TimeEntryManager.saveTimeEntryEdit(holder.entry, { status: 'planned' })
    return
  }
  if (holder.kind === 'timeEntry')
    TimeEntrySource.update(holder.entry.id, {
      webhookCapture: null,
      deletedAt: new Date(),
    })
  else
    MatchSource.update(holder.entry.id, {
      webhookCapture: null,
      deletedAt: new Date(),
    })
}

function validateTarget(
  capture: WebhookCapture,
  target: RecordingHolder | null,
  result: Result
): asserts target is RecordingHolder {
  if (!target || target.entry.deletedAt)
    throw new Error(loc.no.recording.error.target)
  if (target.kind !== (capture.totalPlayers === 1 ? 'timeEntry' : 'match'))
    throw new Error(loc.no.recording.error.players)
  if (target.entry.session !== capture.session)
    throw new Error(loc.no.recording.error.session)
  if (target.entry.webhookCapture === capture.id)
    throw new Error(loc.no.recording.error.same)
  validateOwner(target, result)
}

function validateOwner(holder: RecordingHolder, result: Result): void {
  if (
    holder.kind === 'timeEntry' &&
    holder.entry.tieBreaker &&
    result.track !== holder.entry.track
  )
    throw new Error(loc.no.tournament.owned)
  if (
    holder.kind === 'match' &&
    TournamentManager.enrich([holder.entry])[0].tournament?.readOnly
  )
    throw new Error(loc.no.tournament.owned)
}

export default class RecordingManager {
  static getRecordings(session: string): Recording[] {
    const captures = WebhookSource.getCapturesBySession(session).filter(
      capture => {
        const holder = holderOf(capture.id)
        return !holder || holder.entry.session === capture.session
      }
    )
    const holders = captures.map(capture => holderOf(capture.id))
    const enriched = new Map(
      TournamentManager.enrich(
        holders.flatMap(holder =>
          holder?.kind === 'match' ? [holder.entry] : []
        )
      ).map(match => [match.id, match])
    )
    return captures.map((capture, index) => {
      const holder = holders[index]
      const { track, times } = resultOf(capture, holder)
      return {
        id: capture.id,
        session: capture.session,
        totalPlayers: capture.totalPlayers,
        createdAt: capture.createdAt,
        endedAt: capture.endedAt,
        track,
        times,
        holder:
          holder?.kind === 'match'
            ? {
                kind: 'match',
                entry: enriched.get(holder.entry.id) ?? holder.entry,
              }
            : holder,
      }
    })
  }

  static async onGetRecordings(
    socket: TypedSocket,
    request: EventReq<'get_recordings'>
  ): Promise<EventRes<'get_recordings'>> {
    if (!isRecordingsRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('RecordingsRequest')
      )
    await AuthManager.checkAuth(socket, ['admin', 'moderator'])
    return {
      success: true,
      recordings: RecordingManager.getRecordings(request.session),
    }
  }

  static move(capture: WebhookCapture, request: RecordingTarget): boolean {
    const source = holderOf(capture.id)
    const moving = resultOf(capture, source)
    const target = findTarget(request)
    validateTarget(capture, target, moving)
    if (source && source.entry.session !== capture.session)
      throw new Error(loc.no.recording.error.session)

    const previousId = target.entry.webhookCapture
    const previous = previousId
      ? WebhookSource.findCaptureById(previousId)
      : undefined
    const returning = previous ? resultOf(previous, target) : undefined
    if (source && previous && returning) {
      if (previous.session !== capture.session)
        throw new Error(loc.no.recording.error.session)
      if (!source.entry.deletedAt) validateOwner(source, returning)
    }

    if (previousId) detach(target)
    if (source && previous) detach(source)
    else if (source) release(source)

    let signupChanged = attach(target, capture, moving)
    if (source && previous && returning)
      signupChanged = attach(source, previous, returning) || signupChanged
    return signupChanged
  }

  static async onMoveRecording(
    socket: TypedSocket,
    request: EventReq<'move_recording'>
  ): Promise<EventRes<'move_recording'>> {
    if (!isMoveRecordingRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('MoveRecordingRequest')
      )
    await AuthManager.checkAuth(socket, ['admin', 'moderator'])
    const capture = WebhookSource.findCaptureById(request.recording)
    if (!capture)
      throw new Error(loc.no.error.messages.not_in_db(request.recording))

    const signupChanged = TransactionSource.run(
      () => RecordingManager.move(capture, request.target),
      true
    )

    console.debug(
      new Date().toISOString(),
      socket.id,
      'Moved recording',
      capture.id,
      'to',
      request.target.id
    )

    RatingManager.recalculate()
    if (signupChanged)
      broadcast('all_sessions', await SessionManager.getAllSessions())
    broadcast('all_rankings', RatingManager.onGetRatings())
    broadcast('all_matches', await MatchManager.getAllMatches())
    broadcast('all_time_entries', await TimeEntryManager.getAllTimeEntries())
    await ChugTimeManager.publish()
    TournamentManager.publish(socket.id)

    return { success: true }
  }
}
