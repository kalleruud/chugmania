import loc from '@common/locale/locales'
import {
  isMatchBroadcastRequest,
  type BroadcastSeat,
} from '@common/models/match'
import {
  isTrackSectorsRequest,
  type SectorRecord,
  type TimeRecord,
} from '@common/models/minimap'
import type { EventReq, EventRes } from '@common/models/socket.io'
import type { CreateTrack, Game, TrackRow } from '@common/models/track'
import { isUnplayed } from '@common/utils/activeEntry'
import { isRecord } from '@common/utils/utils'
import { DateTime } from 'luxon'
import type { TrackLevel } from '../../database/schema'
import MatchSource from '../../database/sources/match.source'
import SessionSource from '../../database/sources/session.source'
import TimeEntrySource from '../../database/sources/timeEntry.source'
import TrackSource from '../../database/sources/track.source'
import TransactionSource from '../../database/sources/transaction.source'
import WebhookSource, {
  type WebhookCapture,
} from '../../database/sources/webhook.source'
import { isWebhookEvent } from '../models/webhook'
import type {
  EndEvent,
  Event,
  Map,
  StartEvent,
} from '../models/webhook.generated'
import { broadcast, type TypedSocket } from '../server'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import MatchManager from './match.manager'
import MinimapManager from './minimap/minimap.manager'
import TimeEntryManager from './timeEntry.manager'
import TrackManager from './track.manager'
import WebhookPlanned, {
  firstFinish,
  isChug,
  isTimedFinish,
  type Rows,
} from './webhook.planned'

type PlayerTimes = {
  finishDurationMs: number | null
  chugDurationMs: number | null
}

type Capture = WebhookCapture

type SectorTime = { sector: number; durationMs: number; isLapEnd: boolean }

const MAX_BROADCAST_SEGMENTS = 1000

export class WebhookError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function trackLevelFromWebhook(map: Map, game: Game): TrackLevel {
  switch (map.level) {
    case 'white':
    case 'green':
    case 'blue':
    case 'red':
    case 'black':
    case 'custom':
      return map.level
  }
  const isCampaign =
    game === 'turbo' && map.author === 'Nadeo' && /^\d+$/.test(map.name)
  const number = Number(map.name)
  return isCampaign && number > 0
    ? TrackManager.campaignLevel(number)
    : 'custom'
}

function trackMetadataFromWebhook(map: Map) {
  return {
    uid: map.uid,
    author: map.author,
    environment: map.environment,
    authorMedalMs: map.medalTimesMs.author || null,
    goldMedalMs: map.medalTimesMs.gold || null,
    silverMedalMs: map.medalTimesMs.silver || null,
    bronzeMedalMs: map.medalTimesMs.bronze || null,
    isLaps: map.isLaps,
    totalLaps: map.totalLaps ?? null,
    checkpointsPerLap: map.checkpointsPerLap,
  }
}

export default class WebhookManager {
  static findSession(now = new Date(), id?: string) {
    const yesterday = DateTime.fromJSDate(now, { zone: 'Europe/Oslo' })
      .startOf('day')
      .minus({ days: 1 })
      .toJSDate()
    return SessionSource.findStartedWithin(now, yesterday, id)
  }

  private static events(capture: string): Event[] {
    return WebhookManager.received(capture).map(({ event }) => event)
  }

  private static received(capture: string) {
    return WebhookSource.getEvents(capture).map(row => {
      const event: unknown = JSON.parse(row.rawPayload)
      if (!isWebhookEvent(event))
        throw new Error('Invalid stored webhook event')
      return { event, receivedAt: row.createdAt.getTime() }
    })
  }

  private static sectorTimes(
    events: Event[],
    playerIndex: number
  ): SectorTime[] {
    const start = events.find(event => event.type === 'start')
    const perLap = start?.map?.checkpointsPerLap
    if (perLap === undefined) return []
    let previous = { index: 0, durationMs: 0 }
    return events.flatMap(event => {
      if (
        (event.type !== 'checkpoint' &&
          event.type !== 'lap' &&
          event.type !== 'finish') ||
        event.player.playerIndex !== playerIndex
      )
        return []
      const index =
        event.type === 'checkpoint'
          ? event.checkpoint.checkpointLapIndex
          : perLap + 1
      const durationMs = event.durationMs - previous.durationMs
      const isNext = index === previous.index + 1 && durationMs > 0
      previous = {
        index: event.type === 'checkpoint' ? index : 0,
        durationMs: event.durationMs,
      }
      const isLapEnd = event.type !== 'checkpoint'
      return isNext ? [{ sector: index - 1, durationMs, isLapEnd }] : []
    })
  }

  private static lapTimes(sectors: SectorTime[]): number[] {
    let lap: number | undefined
    let next = 0
    return sectors.flatMap(({ sector, durationMs, isLapEnd }) => {
      if (sector === 0) lap = durationMs
      else if (sector === next && lap !== undefined) lap += durationMs
      else lap = undefined
      next = sector + 1
      const time = isLapEnd ? lap : undefined
      if (isLapEnd) lap = undefined
      return time === undefined ? [] : [time]
    })
  }

  static trackRecords(track: string): {
    sectors: SectorRecord[]
    bestLap: TimeRecord | null
  } {
    const best = new Map<number, SectorRecord>()
    let bestLap: TimeRecord | null = null
    for (const { capture, users } of WebhookSource.getTrackRuns(track)) {
      const events = this.events(capture)
      users.forEach((user, playerIndex) => {
        if (!user) return
        const sectors = this.sectorTimes(events, playerIndex)
        for (const { sector, durationMs } of sectors) {
          const current = best.get(sector)
          if (!current || durationMs < current.durationMs)
            best.set(sector, { sector, durationMs, user })
        }
        for (const durationMs of this.lapTimes(sectors))
          if (!bestLap || durationMs < bestLap.durationMs)
            bestLap = { durationMs, user }
      })
    }
    return {
      sectors: [...best.values()].sort((a, b) => a.sector - b.sector),
      bestLap,
    }
  }

  private static checkpoint(event: Event) {
    if (
      event.type !== 'checkpoint' &&
      event.type !== 'lap' &&
      event.type !== 'finish'
    )
      return undefined
    const point = event.checkpoint as
      Partial<typeof event.checkpoint> | undefined
    if (point?.lapNumber === undefined) return undefined
    if (point.checkpointLapIndex === undefined) return undefined
    return {
      lap: point.lapNumber,
      index: point.checkpointLapIndex,
      overall: point.checkpointIndex,
    }
  }

  private static layout(
    events: Event[],
    track:
      { totalLaps: number | null; checkpointsPerLap: number | null } | undefined
  ) {
    const start = events.find(e => e.type === 'start')
    let observedSectors = 1
    let observedLaps = 1
    let finishLap: number | undefined
    let capturedSectors: number | undefined
    for (const event of events) {
      const point = WebhookManager.checkpoint(event)
      if (!point) continue
      if (event.type === 'finish') {
        if (!isTimedFinish(event)) continue
        finishLap ??= point.lap
        capturedSectors = Math.max(capturedSectors ?? 0, point.index)
      }
      observedLaps = Math.max(observedLaps, point.lap)
      const sectors = event.type === 'finish' ? point.index : point.index + 1
      observedSectors = Math.max(observedSectors, sectors)
      if (point.lap > 1 && point.overall !== undefined) {
        const perLapSeen = (point.overall - point.index) / (point.lap - 1)
        if (Number.isInteger(perLapSeen))
          capturedSectors = Math.max(capturedSectors ?? 0, perLapSeen)
      }
    }
    const declared = start?.map?.checkpointsPerLap
    const saved = track?.checkpointsPerLap
    let sectors = Math.max(observedSectors, capturedSectors ?? (saved ?? 0) + 1)
    if (declared != null) sectors = declared + 1
    const totalLaps = start?.map?.totalLaps
    let laps =
      totalLaps ?? finishLap ?? Math.max(track?.totalLaps ?? 1, observedLaps)
    if (start?.map?.isLaps === false) laps = totalLaps ?? 1
    return { laps, sectors }
  }

  private static replay(
    events: Event[],
    seats: BroadcastSeat[],
    laps: number,
    sectors: number
  ) {
    let elapsed = 0
    const firsts = seats.map((_, player) => firstFinish(events, player))
    const cutoff = Math.min(
      ...firsts.flatMap(finish => (finish ? [finish.durationMs] : []))
    )
    for (const event of events) {
      if (event.durationMs > cutoff) continue
      elapsed = Math.max(elapsed, event.durationMs)
      if (
        event.type === 'end' ||
        event.type === 'start' ||
        event.type === 'respawn'
      )
        continue
      const seat = seats.at(event.player.playerIndex)
      if (!seat) continue
      if (event.type === 'first_throttle') {
        seat.chug ??= Math.max(0, event.durationMs)
        continue
      }
      const point = WebhookManager.checkpoint(event)
      let index = point ? (point.lap - 1) * sectors + point.index : NaN
      if (event.type === 'finish') {
        if (event !== firsts.at(event.player.playerIndex)) continue
        index = laps * sectors
        seat.finish = event.durationMs
      }
      if (index > 0 && index <= laps * sectors)
        seat.splits[index] ??= event.durationMs
    }
    return elapsed
  }

  static async onGetMatchBroadcast(
    socket: TypedSocket,
    request: EventReq<'get_match_broadcast'>
  ): Promise<EventRes<'get_match_broadcast'>> {
    await AuthManager.checkAuth(socket, undefined, true)
    if (!isMatchBroadcastRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('MatchBroadcastRequest')
      )
    const row = MatchSource.findById(request.id)
    const match =
      row && !row.deletedAt ? MatchManager.shown([row]).at(0) : undefined
    if (!match) throw new Error(loc.no.error.messages.not_in_db(request.id))
    const received = match.webhookCapture
      ? WebhookManager.received(match.webhookCapture)
      : []
    const unbroken: Event[] = []
    for (const { event } of received) {
      const previous = unbroken.at(-1)
      if (previous && event.sequence !== previous.sequence + 1) break
      unbroken.push(event)
    }
    const all = received.map(({ event }) => event)
    const end = all.find((event): event is EndEvent => event.type === 'end')
    const pending =
      isUnplayed(match) &&
      end?.endReason === 'completed' &&
      !unbroken.includes(end) &&
      !all.some(isTimedFinish)
    const live = match.status === 'in_progress' && !end
    const events = live || pending ? unbroken : all
    const track = match.track
      ? TrackSource.findById(match.track, true)
      : undefined
    const { laps, sectors } = WebhookManager.layout(events, track)
    if (
      !Number.isSafeInteger(laps) ||
      !Number.isSafeInteger(sectors) ||
      laps < 1 ||
      sectors < 1 ||
      laps * sectors > MAX_BROADCAST_SEGMENTS
    )
      throw new Error(loc.no.match.error.invalid_layout)
    const seats: BroadcastSeat[] = [
      match.user1ChugDurationMs,
      match.user2ChugDurationMs,
    ].map(chug => ({
      chug: events.length ? null : chug,
      finish: null,
      splits: {},
    }))
    const replayed =
      match.status === 'cancelled'
        ? events.filter(event => event.type !== 'finish')
        : events
    let elapsed = WebhookManager.replay(replayed, seats, laps, sectors)
    let running = false
    if (end && !seats.some(s => s.finish))
      elapsed = events.reduce(
        (latest, event) => Math.max(latest, event.durationMs),
        elapsed
      )
    if (live && events.length && !seats.some(s => s.finish)) {
      running = true
      const raceStart = received.reduce(
        (start, { event, receivedAt }) =>
          Math.min(start, receivedAt - event.durationMs),
        Infinity
      )
      elapsed = Math.max(elapsed, Date.now() - raceStart)
    }
    return {
      success: true,
      match,
      elapsed,
      running,
      ended: !!end,
      pending,
      laps,
      sectors,
      seats,
    }
  }

  static async onGetTrackSectors(
    socket: TypedSocket,
    request: EventReq<'get_track_sectors'>
  ): Promise<EventRes<'get_track_sectors'>> {
    if (!isTrackSectorsRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('TrackSectorsRequest')
      )
    await AuthManager.checkAuth(socket)
    return { success: true, ...WebhookManager.trackRecords(request.track) }
  }

  static finishers(capture: string): boolean[] {
    const events = this.events(capture)
    return [0, 1].map(playerIndex => !!firstFinish(events, playerIndex))
  }

  private static derivedTimes(
    events: Event[],
    totalPlayers: number
  ): PlayerTimes[] {
    return Array.from({ length: totalPlayers }, (_, playerIndex) => {
      const playerEvents = events
        .filter(
          event =>
            event.type !== 'start' &&
            event.type !== 'end' &&
            event.player.playerIndex === playerIndex
        )
        .sort((a, b) => a.sequence - b.sequence)
      const finish = firstFinish(events, playerIndex)
      return {
        finishDurationMs:
          finish?.durationMs ??
          (playerEvents.length
            ? Math.max(...playerEvents.map(event => event.durationMs))
            : null),
        chugDurationMs: playerEvents.find(isChug)?.durationMs ?? null,
      }
    })
  }

  private static rowTimes(
    capture: Capture,
    { lap, match }: Rows
  ): PlayerTimes[] {
    if (capture.totalPlayers === 1)
      return [
        {
          finishDurationMs: lap?.duration ?? null,
          chugDurationMs: lap?.chugDurationMs ?? null,
        },
      ]
    return [
      {
        finishDurationMs: match?.user1DurationMs ?? null,
        chugDurationMs: match?.user1ChugDurationMs ?? null,
      },
      {
        finishDurationMs: match?.user2DurationMs ?? null,
        chugDurationMs: match?.user2ChugDurationMs ?? null,
      },
    ]
  }

  private static syncTimes(
    capture: Capture,
    before: PlayerTimes[],
    after: PlayerTimes[],
    events: Event[]
  ): void {
    const rows = WebhookPlanned.rows(capture)
    const { lap, match } = rows
    const planned = WebhookPlanned.hasPlayers(rows)
    const done = (event: Event) =>
      planned ? event.type === 'end' : isTimedFinish(event)
    const status =
      (lap ?? match)?.status === 'draft' || events.some(done)
        ? 'draft'
        : 'in_progress'
    const times = this.rowTimes(capture, rows).map((current, i) => {
      const keep = (key: keyof PlayerTimes) => current[key] !== before[i][key]
      return {
        finishDurationMs: keep('finishDurationMs')
          ? current.finishDurationMs
          : after[i].finishDurationMs,
        chugDurationMs: keep('chugDurationMs')
          ? current.chugDurationMs
          : after[i].chugDurationMs,
      }
    })
    if (
      lap &&
      lap.status === status &&
      lap.duration === times[0].finishDurationMs &&
      lap.chugDurationMs === times[0].chugDurationMs
    )
      return
    if (
      match &&
      match.status === status &&
      match.user1DurationMs === times[0].finishDurationMs &&
      match.user2DurationMs === times[1].finishDurationMs &&
      match.user1ChugDurationMs === times[0].chugDurationMs &&
      match.user2ChugDurationMs === times[1].chugDurationMs
    )
      return
    if (lap)
      TimeEntrySource.update(lap.id, {
        status,
        duration: times[0].finishDurationMs,
        chugDurationMs: times[0].chugDurationMs,
      })
    else if (match)
      MatchSource.update(match.id, {
        status,
        user1DurationMs: times[0].finishDurationMs,
        user2DurationMs: times[1].finishDurationMs,
        user1ChugDurationMs: times[0].chugDurationMs,
        user2ChugDurationMs: times[1].chugDurationMs,
      })
  }

  private static publishEntries(): void {
    void Promise.all([
      TimeEntryManager.getAllTimeEntries(),
      MatchManager.getAllMatches(),
    ]).then(([entries, matchRows]) => {
      broadcast('all_time_entries', entries)
      broadcast('all_matches', matchRows)
    })
    void ChugTimeManager.publish()
  }

  static receive(
    event: Event,
    rawPayload: string,
    user: string,
    now = new Date()
  ): string {
    if (event.game.totalPlayers !== 1 && event.game.totalPlayers !== 2)
      throw new WebhookError(
        400,
        'UNSUPPORTED_PLAYER_COUNT',
        'Only one or two players are supported'
      )
    if (
      event.type === 'start' &&
      (!Array.isArray(event.players) ||
        event.players.length !== event.game.totalPlayers ||
        !event.players.every(
          (player: unknown, index: number) =>
            isRecord(player) && player.playerIndex === index
        ))
    )
      throw new WebhookError(
        400,
        'INVALID_ROSTER',
        'Start players must match the game player count and indexes'
      )
    if (
      event.type !== 'start' &&
      event.type !== 'end' &&
      (!Number.isInteger(event.player.playerIndex) ||
        event.player.playerIndex < 0 ||
        event.player.playerIndex >= event.game.totalPlayers)
    )
      throw new WebhookError(400, 'INVALID_PLAYER', 'Invalid player index')
    const outcome = TransactionSource.run(() => {
      let createdTrack: TrackRow | undefined
      let filledTrack: TrackRow | undefined
      const existingEvent = WebhookSource.findEvent(event.eventId)
      if (existingEvent) {
        if (WebhookSource.findCapture(existingEvent.capture)?.user !== user)
          throw new WebhookError(
            403,
            'CAPTURE_FORBIDDEN',
            'Game belongs to another user'
          )
        if (
          JSON.stringify(JSON.parse(existingEvent.rawPayload)) !==
          JSON.stringify(JSON.parse(rawPayload))
        )
          throw new WebhookError(
            409,
            'EVENT_CONFLICT',
            'Event ID already has a different payload'
          )
        return { duplicate: true }
      }
      const existing = WebhookSource.findCapture(event.game.gameId)
      if (existing && existing.user !== user)
        throw new WebhookError(
          403,
          'CAPTURE_FORBIDDEN',
          'Game belongs to another user'
        )
      const session = this.findSession(now, existing?.session)
      if (!session)
        throw new WebhookError(
          503,
          'NO_ACTIVE_SESSION',
          'No active receiver session can register this event'
        )
      const capture =
        existing ??
        WebhookSource.createCapture({
          id: event.game.gameId,
          gameId: event.game.gameId,
          session: session.id,
          user,
          totalPlayers: event.game.totalPlayers,
          sourceGame: event.source.game,
          pluginName: event.source.pluginName,
          pluginVersion: event.source.pluginVersion,
          createdAt: now,
        })
      if (
        capture.totalPlayers !== event.game.totalPlayers ||
        capture.sourceGame !== event.source.game ||
        capture.pluginName !== event.source.pluginName ||
        capture.pluginVersion !== event.source.pluginVersion
      )
        throw new WebhookError(409, 'GAME_CONFLICT', 'Game metadata changed')
      if (WebhookSource.hasSequence(capture.id, event.sequence))
        throw new WebhookError(
          409,
          'SEQUENCE_CONFLICT',
          'Sequence already belongs to another event'
        )
      const previous = this.events(capture.id)
      const beforeTimes = this.derivedTimes(previous, capture.totalPlayers)
      const all = [...previous, event].toSorted(
        (a, b) => a.sequence - b.sequence
      )
      const start = all.find((e): e is StartEvent => e.type === 'start')
      if (event.type === 'start' && previous.some(e => e.type === 'start'))
        throw new WebhookError(409, 'START_CONFLICT', 'Game already started')
      if (start) {
        for (const e of all) {
          if (e.type === 'start' || e.type === 'end') continue
          const expected = start.players.at(e.player.playerIndex)
          if (
            !expected ||
            ['name', 'login', 'localId', 'accountId'].some(
              key =>
                Reflect.get(e.player, key) !== undefined &&
                Reflect.get(e.player, key) !== Reflect.get(expected, key)
            )
          )
            throw new WebhookError(
              409,
              'PLAYER_CONFLICT',
              'Player does not match the start roster'
            )
        }
      }
      if (event.type === 'end' && all.filter(e => e.type === 'end').length > 1)
        throw new WebhookError(409, 'END_CONFLICT', 'Game already ended')
      WebhookSource.createEvent({
        eventId: event.eventId,
        capture: capture.id,
        sequence: event.sequence,
        type: event.type,
        occurredAt: new Date(event.occurredAt),
        rawPayload,
        createdAt: now,
      })
      if (event.type === 'end')
        WebhookSource.markEnded(capture.id, new Date(event.occurredAt))
      const hasTiming = all.some(e => e.type !== 'start' && e.type !== 'end')
      let existingRows = WebhookPlanned.rows(capture)
      const result = existingRows.lap ?? existingRows.match
      if (
        result?.deletedAt ||
        result?.status === 'completed' ||
        result?.status === 'cancelled'
      )
        return {}

      let matchedTrack = start?.map
        ? TrackSource.findByUid(capture.sourceGame, start.map.uid, true)
        : undefined
      if (
        event.type === 'start' &&
        !result &&
        matchedTrack &&
        WebhookPlanned.latch(capture, matchedTrack.id)
      )
        existingRows = WebhookPlanned.rows(capture)
      const latched = WebhookPlanned.hasPlayers(existingRows)
      if (!latched && (!hasTiming || event.type === 'end')) return {}
      const metadata: CreateTrack | undefined = start?.map
        ? {
            ...trackMetadataFromWebhook(start.map),
            name: start.map.name,
            mapType: start.map.type,
            level: trackLevelFromWebhook(start.map, capture.sourceGame),
            game: capture.sourceGame,
            platform: 'pc',
          }
        : undefined
      if (metadata && matchedTrack?.deletedAt) {
        matchedTrack = TrackManager.restoreOrCreate(metadata)
        createdTrack = matchedTrack
      } else if (metadata && matchedTrack) {
        filledTrack = TrackManager.fillEmpty(matchedTrack, metadata)
        matchedTrack = filledTrack ?? matchedTrack
      }
      if (metadata && !matchedTrack) {
        matchedTrack = TrackManager.restoreOrCreate(metadata)
        createdTrack = matchedTrack
      }
      if (matchedTrack && existingRows.lap && !existingRows.lap.track)
        TimeEntrySource.update(existingRows.lap.id, { track: matchedTrack.id })
      if (matchedTrack && existingRows.match && !existingRows.match.track)
        MatchSource.update(existingRows.match.id, { track: matchedTrack.id })
      if (capture.totalPlayers === 1 && !existingRows.lap)
        TimeEntrySource.create({
          webhookCapture: capture.id,
          session: capture.session,
          track: matchedTrack?.id,
          status: 'in_progress',
          createdAt: now,
        })
      if (capture.totalPlayers === 2 && !existingRows.match)
        MatchSource.create({
          webhookCapture: capture.id,
          session: capture.session,
          track: matchedTrack?.id,
          status: 'in_progress',
          createdAt: now,
        })
      const afterTimes = this.derivedTimes(all, capture.totalPlayers)
      this.syncTimes(capture, beforeTimes, afterTimes, all)
      const completed =
        matchedTrack && WebhookPlanned.complete(capture, matchedTrack.id, all)
      return { createdTrack, filledTrack, completed, latched }
    }, true)
    if (outcome.duplicate) return 'Duplicate ignored'
    const { createdTrack, filledTrack, completed } = outcome
    if (createdTrack || filledTrack)
      void TrackManager.getAllTracks().then(all => broadcast('all_tracks', all))
    if (createdTrack)
      TrackManager.resolveNextMapId(createdTrack).catch(console.error)
    if (createdTrack || filledTrack) MinimapManager.refresh()
    if (createdTrack && !completed) void AchievementManager.publish()
    WebhookPlanned.publish(completed, !!outcome.latched)
    this.publishEntries()
    return 'Stored'
  }
}
