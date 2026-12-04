import loc from '@common/locale/locales'
import type { TournamentConfig } from '@common/models/tournament'
import type { Track } from '@common/models/track'
import { getTournamentStages } from '@common/utils/tournament'
import { describe, expect, test } from 'bun:test'
import express from 'express'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import MatchSource from '../backend/database/sources/match.source'
import TimeEntrySource from '../backend/database/sources/timeEntry.source'
import TrackSource from '../backend/database/sources/track.source'
import WebhookSource from '../backend/database/sources/webhook.source'
import { createWebhookRouter } from '../backend/src/endpoints/webhook'
import ActiveEntryManager from '../backend/src/managers/activeEntry.manager'
import AdminManager from '../backend/src/managers/admin.manager'
import MatchManager from '../backend/src/managers/match.manager'
import RatingManager from '../backend/src/managers/rating.manager'
import RecordingManager from '../backend/src/managers/recording.manager'
import SessionManager from '../backend/src/managers/session.manager'
import TimeEntryManager from '../backend/src/managers/timeEntry.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import TrackManager from '../backend/src/managers/track.manager'
import UserManager from '../backend/src/managers/user.manager'
import WebhookManager from '../backend/src/managers/webhook.manager'
import { isWebhookEvent } from '../backend/src/models/webhook'
import type {
  Event,
  Map,
  Source,
} from '../backend/src/models/webhook.generated'
import { broadcast, type TypedSocket } from '../backend/src/server'
import nextEvents from './fixtures/webhook-next.json'
import turboEvents from './fixtures/webhook-turbo.json'
import { fetchNextMapId } from './setup'
import { assertResponse, createSession, createUser, login } from './utils'

async function startedSession(socket: TypedSocket, date: Date) {
  const session = await createSession(socket, [])
  assertResponse(
    await SessionManager.onEditSession(socket, {
      type: 'EditSessionRequest',
      id: session.id,
      date,
    })
  )
  return session.id
}

function capture(now: Date, totalPlayers: number, game: Source['game']) {
  const base = {
    schemaVersion: '1.0.0',
    occurredAt: now.toISOString(),
    game: { gameId: randomUUID(), totalPlayers },
    source: {
      pluginName: 'TM Webhooks',
      pluginVersion: '1.0.0',
      game,
    } satisfies Source,
  }
  const player = (playerIndex: number) => ({
    playerIndex,
    name: `Private ${playerIndex}`,
  })
  const send = (event: Event) => {
    return WebhookManager.receive(event, JSON.stringify(event), now)
  }
  return {
    id: base.game.gameId,
    retryFinish: (sequence: number, durationMs: number) => {
      const event: Event = {
        ...base,
        eventId: randomUUID(),
        type: 'finish',
        sequence,
        durationMs,
        player: player(0),
        checkpoint: { checkpointIndex: 2, checkpointLapIndex: 2, lapNumber: 1 },
      }
      expect(send(event)).toBe('Stored')
      expect(send(event)).toBe('Duplicate ignored')
    },
    start: (map: Map | null = null) =>
      send({
        ...base,
        eventId: randomUUID(),
        type: 'start',
        sequence: 0,
        durationMs: 0,
        players: Array.from({ length: totalPlayers }, (_, i) => player(i)),
        map,
        mode: null,
      }),
    finish: (
      sequence: number,
      playerIndex: number,
      durationMs: number,
      type: 'checkpoint' | 'lap' | 'respawn' | 'finish' = 'finish'
    ) =>
      send({
        ...base,
        eventId: randomUUID(),
        type,
        sequence,
        durationMs,
        player: player(playerIndex),
        checkpoint: { checkpointIndex: 2, checkpointLapIndex: 2, lapNumber: 1 },
      }),
    throttle: (sequence: number, playerIndex: number, durationMs: number) =>
      send({
        ...base,
        eventId: randomUUID(),
        type: 'first_throttle',
        sequence,
        durationMs,
        player: player(playerIndex),
      }),
    end: (sequence: number, endReason: 'completed' | 'aborted' = 'completed') =>
      send({
        ...base,
        eventId: randomUUID(),
        type: 'end',
        sequence,
        durationMs: 20000,
        endReason,
      }),
  }
}

function knownMap(uid: string) {
  const map: Map = {
    uid,
    name: uid,
    author: 'Mapper',
    environment: 'Stadium',
    type: 'Race',
    isLaps: false,
    checkpointsPerLap: 2,
    medalTimesMs: { author: 10000, gold: 12000, silver: 14000, bronze: 16000 },
  }
  const track = TrackSource.create({ uid, name: map.name, game: 'turbo' })
  return { map, track }
}

async function planLap(
  socket: TypedSocket,
  id: string,
  user: string,
  session: string,
  track: string,
  createdAt: Date
) {
  assertResponse(
    await TimeEntryManager.onPostTimeEntry(socket, {
      type: 'CreateTimeEntryRequest',
      id,
      createdAt,
      user,
      session,
      track,
      status: 'planned',
    })
  )
}

describe('webhook captures latch onto the active entry', () => {
  test('the active planned lap takes the capture and completes once', async () => {
    const driver = createUser('active-webhook-driver', 'admin')
    const other = createUser('active-webhook-other')
    const socket = await login(driver)
    const now = new Date('2035-02-01T12:00:00Z')
    const session = await startedSession(socket, now)
    const { map, track } = knownMap('active-webhook-laps')
    await planLap(
      socket,
      'active-lap',
      driver.id,
      session,
      track.id,
      new Date(1)
    )
    await planLap(socket, 'next-lap', other.id, session, track.id, new Date(2))
    const rows = async () =>
      (await TimeEntryManager.getAllTimeEntries()).filter(
        row => row.session === session
      )
    const row = async (id: string) => (await rows()).find(row => row.id === id)

    const first = capture(now, 1, 'turbo')
    first.start(map)
    expect(await row('active-lap')).toMatchObject({
      status: 'in_progress',
      webhookCapture: first.id,
      user: driver.id,
    })

    const competing = capture(now, 1, 'turbo')
    competing.start(map)
    competing.finish(1, 0, 900)
    expect(await row('next-lap')).toMatchObject({
      status: 'planned',
      webhookCapture: null,
    })
    expect(
      (await rows()).find(row => row.webhookCapture === competing.id)
    ).toMatchObject({ status: 'draft', user: null })

    first.end(3)
    first.retryFinish(2, 1100)
    expect(await row('active-lap')).toMatchObject({ status: 'draft' })
    first.throttle(1, 0, 200)
    expect(await rows()).toHaveLength(3)
    expect(await row('active-lap')).toMatchObject({
      status: 'completed',
      user: driver.id,
      track: track.id,
      duration: 1100,
      chugDurationMs: 200,
    })
    expect(broadcast).toHaveBeenCalledWith('all_rankings', expect.any(Array))
    expect(broadcast).toHaveBeenCalledWith(
      'all_time_entries',
      expect.arrayContaining([
        expect.objectContaining({ id: 'active-lap', status: 'completed' }),
      ])
    )

    const second = capture(now, 1, 'turbo')
    second.start(map)
    expect(await row('next-lap')).toMatchObject({
      status: 'in_progress',
      webhookCapture: second.id,
      user: other.id,
    })
    second.throttle(1, 0, 99)
    second.finish(2, 0, 400, 'respawn')
    second.end(3, 'aborted')
    expect(await row('next-lap')).toMatchObject({
      status: 'planned',
      webhookCapture: null,
      duration: null,
      chugDurationMs: null,
    })
    expect(await rows()).toHaveLength(3)

    const rerun = capture(now, 1, 'turbo')
    rerun.start(map)
    expect(await row('next-lap')).toMatchObject({
      status: 'in_progress',
      webhookCapture: rerun.id,
    })
    rerun.throttle(1, 0, 50)
    rerun.finish(2, 0, 700, 'checkpoint')
    rerun.end(3, 'aborted')
    expect(await row('next-lap')).toMatchObject({
      status: 'completed',
      webhookCapture: rerun.id,
      duration: null,
      chugDurationMs: null,
    })
  })

  test('other tracks, player counts and late starts fall back to drafts', async () => {
    const driver = createUser('fallback-webhook-driver', 'admin')
    const socket = await login(driver)
    const now = new Date('2035-02-05T12:00:00Z')
    const session = await startedSession(socket, now)
    const { map, track } = knownMap('fallback-webhook-planned')
    const { map: otherMap } = knownMap('fallback-webhook-other')
    await planLap(
      socket,
      'fallback-lap',
      driver.id,
      session,
      track.id,
      new Date(1)
    )

    const wrongTrack = capture(now, 1, 'turbo')
    wrongTrack.start(otherMap)
    wrongTrack.finish(1, 0, 1000)
    wrongTrack.end(2)

    const twoPlayers = capture(now, 2, 'turbo')
    twoPlayers.start(map)
    twoPlayers.finish(1, 0, 1000)

    const lateStart = capture(now, 1, 'turbo')
    lateStart.finish(1, 0, 1000)
    lateStart.start(map)

    const rows = (await TimeEntryManager.getAllTimeEntries()).filter(
      row => row.session === session
    )
    expect(rows.find(row => row.id === 'fallback-lap')).toMatchObject({
      status: 'planned',
      webhookCapture: null,
    })
    expect(
      rows.filter(row => row.status === 'draft' && row.user === null)
    ).toHaveLength(2)
    const [draft] = MatchManager.getAllBySession(session)
    expect(draft).toMatchObject({ status: 'draft', user1: null, user2: null })
    const opponent = createUser('fallback-webhook-opponent')
    assertResponse(
      await MatchManager.onEditMatch(socket, {
        type: 'EditMatchRequest',
        id: draft.id,
        user1: driver.id,
        user2: opponent.id,
      })
    )
    twoPlayers.throttle(2, 1, 250)
    expect(MatchManager.getAllBySession(session)[0]).toMatchObject({
      status: 'draft',
      user2ChugDurationMs: 250,
    })
    twoPlayers.finish(3, 1, 1200)
    expect(MatchManager.getAllBySession(session)[0]).toMatchObject({
      status: 'completed',
      winner: driver.id,
    })
  })

  test('a pinned match takes the capture with slot 0 as player 1', async () => {
    const first = createUser('pinned-match-first', 'admin')
    const second = createUser('pinned-match-second')
    const socket = await login(first)
    const now = new Date('2035-02-03T12:00:00Z')
    const session = await startedSession(socket, now)
    const { map, track } = knownMap('pinned-webhook-match')
    await planLap(
      socket,
      'unpinned-lap',
      first.id,
      session,
      track.id,
      new Date(1)
    )
    assertResponse(
      await MatchManager.onCreateMatch(socket, {
        type: 'CreateMatchRequest',
        user1: first.id,
        user2: second.id,
        session,
        track: track.id,
        status: 'planned',
      })
    )
    const [planned] = MatchManager.getAllBySession(session)
    assertResponse(
      await ActiveEntryManager.onSetActiveEntry(socket, {
        type: 'SetActiveEntryRequest',
        session,
        entry: { kind: 'match', id: planned.id },
      })
    )
    const skip = capture(now, 2, 'turbo')
    skip.start(map)
    skip.throttle(1, 0, 30)
    skip.end(2)
    expect(MatchManager.getAllBySession(session)).toHaveLength(1)
    expect(MatchManager.getAllBySession(session)[0]).toMatchObject({
      id: planned.id,
      status: 'planned',
      webhookCapture: null,
      duration: null,
      user1ChugDurationMs: null,
    })
    const game = capture(now, 2, 'turbo')
    game.start(map)
    game.throttle(1, 1, 300)
    game.finish(2, 1, 1000)
    expect(MatchManager.getAllBySession(session)[0]).toMatchObject({
      status: 'in_progress',
      user2DurationMs: 1000,
    })
    game.finish(3, 0, 1200)
    expect(MatchManager.getAllBySession(session)).toHaveLength(1)
    expect(MatchManager.getAllBySession(session)[0]).toMatchObject({
      id: planned.id,
      status: 'completed',
      webhookCapture: game.id,
      user1: first.id,
      user2: second.id,
      user1DurationMs: 1200,
      user2DurationMs: 1000,
      user2ChugDurationMs: 300,
      winner: second.id,
      duration: 1000,
    })
  })

  test('captures complete the original tournament fixture and publish progression', async () => {
    const players = ['a', 'b', 'c', 'd'].map((suffix, index) =>
      createUser(`webhook-tournament-${suffix}`, index === 0 ? 'admin' : 'user')
    )
    const socket = await login(players[0])
    const now = new Date('2035-02-07T12:00:00Z')
    const session = await createSession(
      socket,
      players.map(({ id }) => ({ user: id, response: 'yes' }))
    )
    assertResponse(
      await SessionManager.onEditSession(socket, {
        type: 'EditSessionRequest',
        id: session.id,
        date: now,
      })
    )
    const { map, track } = knownMap('webhook-tournament')
    const config: TournamentConfig = {
      session: session.id,
      owner: players[0].id,
      previewVisibility: 'visible',
      groupsCount: 1,
      advancementCount: 2,
      eliminationType: 'single',
      stageTracks: {},
      tieBreakerTrack: track.id,
    }
    for (const stage of getTournamentStages(config, players.length))
      config.stageTracks[stage] = [track.id]
    const draft = await TournamentManager.onCreate(socket, {
      session: session.id,
    })
    assertResponse(draft)
    assert(draft.details?.configKey)
    const saved = await TournamentManager.onUpdate(socket, {
      config,
      configKey: draft.details.configKey,
    })
    assertResponse(saved)
    assert(saved.details?.previewKey)
    const started = await TournamentManager.onStart(socket, {
      session: session.id,
      previewKey: saved.details.previewKey,
    })
    assertResponse(started)
    const planned = started.details?.matches.find(
      match => match.stage === 'group'
    )
    const final = started.details?.matches.find(
      match => match.stage === 'final'
    )
    assert(planned?.user1 && planned.user2 && final)
    const match = (id: string) =>
      TournamentManager.getDetails(session.id)?.matches.find(
        match => match.id === id
      )

    const game = capture(now, 2, 'turbo')
    game.start(map)
    expect(match(planned.id)).toMatchObject({
      status: 'in_progress',
      webhookCapture: game.id,
      tournament: planned.tournament,
    })
    game.retryFinish(1, 1000)
    game.finish(2, 1, 1200)
    game.end(3)
    const details = TournamentManager.getDetails(session.id)
    expect(details?.progress.groupDecided).toBe(1)
    expect(match(planned.id)).toMatchObject({
      status: 'completed',
      winner: planned.user1,
      tournament: planned.tournament,
      user1DurationMs: 1000,
      user2DurationMs: 1200,
    })
    expect(match(final.id)).toMatchObject({
      status: 'planned',
      webhookCapture: null,
    })
    expect(MatchManager.getAllBySession(session.id)).toHaveLength(
      details?.matches.length ?? 0
    )

    const tied = players.find(
      player => ![planned.user1, planned.user2].includes(player.id)
    )
    assert(tied)
    const winsAgainst = new Map([
      [planned.user1, planned.user2],
      [planned.user2, tied.id],
      [tied.id, planned.user1],
    ])
    for (const row of details?.matches ?? []) {
      if (row.stage !== 'group' || row.id === planned.id) continue
      assert(row.user1 && row.user2)
      const winner =
        winsAgainst.get(row.user1) === row.user2 ||
        (winsAgainst.has(row.user1) && !winsAgainst.has(row.user2))
          ? row.user1
          : row.user2
      assertResponse(
        await MatchManager.onEditMatch(socket, {
          type: 'EditMatchRequest',
          id: row.id,
          status: 'completed',
          winner,
        })
      )
    }
    const tieBreakers = TournamentManager.getDetails(session.id)?.tieBreakers
    assert(tieBreakers)
    assert(tieBreakers.some(lap => lap.required))
    for (const [index] of tieBreakers.entries()) {
      const lap = capture(now, 1, 'turbo')
      lap.start(map)
      lap.finish(1, 0, 1450 + index)
      lap.end(2)
      expect(
        TournamentManager.getDetails(session.id)?.tieBreakers.find(
          row => row.webhookCapture === lap.id
        )
      ).toMatchObject({
        status: 'completed',
        tieBreaker: true,
        duration: 1450 + index,
      })
    }

    const readyFinal = match(final.id)
    assert(readyFinal?.user1 && readyFinal.user2)
    const finalGame = capture(now, 2, 'turbo')
    finalGame.start(map)
    finalGame.throttle(1, 0, 320)
    await assert.rejects(
      MatchManager.onEditMatch(socket, {
        type: 'EditMatchRequest',
        id: planned.id,
        status: 'planned',
        winner: null,
      })
    )
    expect(match(final.id)).toMatchObject({
      status: 'in_progress',
      webhookCapture: finalGame.id,
      user1: readyFinal.user1,
      user2: readyFinal.user2,
      user1ChugDurationMs: 320,
    })
    finalGame.finish(2, 0, 1500)
    finalGame.finish(3, 1, 1500)
    expect(match(final.id)).toMatchObject({
      status: 'draft',
      winner: null,
      user1DurationMs: 1500,
      user2DurationMs: 1500,
    })
  })
})

test('webhook entries use normal feeds, status updates and millisecond times', async () => {
  const participant = createUser('entry-lifecycle')
  const socket = await login(participant)
  const now = new Date('2030-01-14T12:00:00.000Z')
  const admin = await login(createUser('entry-lifecycle-admin', 'admin'))
  const session = await startedSession(admin, now)
  const game = capture(now, 1, 'turbo')
  game.start()
  game.throttle(1, 0, 1023)
  const entry = (await TimeEntryManager.getAllTimeEntries()).find(
    row => row.session === session
  )
  assert(entry)
  expect(entry).toMatchObject({
    status: 'in_progress',
    user: null,
    track: null,
  })
  game.finish(2, 0, 12347)
  expect(
    (await TimeEntryManager.getAllTimeEntries()).find(
      row => row.id === entry.id
    )
  ).toMatchObject({
    status: 'draft',
    duration: 12347,
  })
  assertResponse(
    await TimeEntryManager.onEditTimeEntry(socket, {
      type: 'EditTimeEntryRequest',
      id: entry.id,
      user: participant.id,
      status: 'draft',
      duration: 12349,
    })
  )
  game.throttle(3, 0, 1023)
  game.finish(4, 0, 11001)
  game.end(5)
  expect(
    (await TimeEntryManager.getAllTimeEntries()).find(
      row => row.id === entry.id
    )
  ).toMatchObject({
    duration: 12349,
    chugDurationMs: 1023,
    status: 'draft',
  })
  assertResponse(
    await TimeEntryManager.onEditTimeEntry(socket, {
      type: 'EditTimeEntryRequest',
      id: entry.id,
      status: 'completed',
    })
  )
  expect(
    (await TimeEntryManager.getAllTimeEntries()).find(
      row => row.id === entry.id
    )
  ).toMatchObject({
    user: participant.id,
    track: null,
    status: 'completed',
  })
  expect(broadcast).toHaveBeenCalledWith(
    'all_time_entries',
    await TimeEntryManager.getAllTimeEntries()
  )
})

test('normal updates support DNF and reject edits to deleted webhook entries', async () => {
  const admin = await login(createUser('dnf-admin', 'admin'))
  const participant = createUser('dnf-user')
  const socket = await login(participant)
  const now = new Date('2030-01-15T12:00:00.000Z')
  const session = await startedSession(admin, now)
  const game = capture(now, 1, 'turbo')
  game.start()
  game.finish(1, 0, 20000, 'checkpoint')
  game.end(2)
  const entry = (await TimeEntryManager.getAllTimeEntries()).find(
    row => row.session === session
  )
  assert(entry)
  assertResponse(
    await TimeEntryManager.onEditTimeEntry(socket, {
      type: 'EditTimeEntryRequest',
      id: entry.id,
      user: participant.id,
      status: 'completed',
      duration: null,
    })
  )
  expect(
    (await TimeEntryManager.getAllTimeEntries()).find(
      row => row.id === entry.id
    )
  ).toMatchObject({ status: 'completed', duration: null })
  assertResponse(
    await TimeEntryManager.onEditTimeEntry(socket, {
      type: 'EditTimeEntryRequest',
      id: entry.id,
      status: 'draft',
    })
  )
  assertResponse(
    await UserManager.onDeleteUser(admin, {
      type: 'DeleteUserRequest',
      id: participant.id,
    })
  )
  await assert.rejects(
    TimeEntryManager.onEditTimeEntry(admin, {
      type: 'EditTimeEntryRequest',
      id: entry.id,
      status: 'completed',
    })
  )
})

test('webhook matches create tracks by uid and complete through normal match edits', async () => {
  const admin = await login(createUser('match-entry-admin', 'admin'))
  const first = createUser('match-entry-first')
  const second = createUser('match-entry-second')
  const outsider = await login(createUser('match-entry-outsider'))
  const moderator = await login(
    createUser('match-entry-moderator', 'moderator')
  )
  const participant = await login(first)
  const { onEditMatch } = MatchManager
  const now = new Date('2030-01-16T12:00:00.000Z')
  const session = await startedSession(admin, now)
  const map: Map = {
    uid: 'normal-feed-map',
    level: 'green',
    name: 'New map',
    author: 'Mapper',
    environment: 'Stadium',
    type: 'Race',
    isLaps: false,
    checkpointsPerLap: 2,
    medalTimesMs: { author: 10000, gold: 12000, silver: 14000, bronze: 16000 },
  }
  const game = capture(now, 2, 'next')
  game.start(map)
  game.throttle(1, 0, 1000)
  const match = (await MatchManager.getAllMatches()).find(
    row => row.session === session
  )
  assert(match)
  const track = (await TrackManager.getAllTracks()).find(
    track => track.uid === map.uid
  )
  assert(track)
  expect(track.level).toBe('green')
  expect(match).toMatchObject({ status: 'in_progress', track: track.id })
  game.finish(2, 0, 10001)
  game.finish(3, 1, 12003)
  game.end(4)
  await assert.rejects(
    onEditMatch(outsider, {
      type: 'EditMatchRequest',
      id: match.id,
      status: 'completed',
    })
  )
  assertResponse(
    await onEditMatch(admin, {
      type: 'EditMatchRequest',
      id: match.id,
      user1: first.id,
      user2: second.id,
      status: 'draft',
    })
  )
  expect(RatingManager.getUserRatings(first.id)).toBeUndefined()
  expect(RatingManager.getUserRatings(second.id)).toBeUndefined()
  await assert.rejects(
    onEditMatch(participant, {
      type: 'EditMatchRequest',
      id: match.id,
      status: 'completed',
    })
  )
  assertResponse(
    await onEditMatch(moderator, {
      type: 'EditMatchRequest',
      id: match.id,
      user1: first.id,
      user2: second.id,
      status: 'completed',
    })
  )
  expect(
    (await MatchManager.getAllMatches()).find(row => row.id === match.id)
  ).toMatchObject({
    winner: first.id,
    duration: 10001,
    status: 'completed',
  })
  expect(RatingManager.getUserRatings(first.id)).toBeDefined()
  expect(RatingManager.getUserRatings(second.id)).toBeDefined()
  const repeated = capture(now, 1, 'next')
  repeated.start(map)
  expect(
    (await TrackManager.getAllTracks()).filter(track => track.uid === map.uid)
  ).toHaveLength(1)
  const exported = await AdminManager.onExportCsv(admin, {
    table: 'webhookEvents',
  })
  assertResponse(exported)
  expect(exported.csv).toContain('rawPayload')
  const imported = await AdminManager.onImportCsv(admin, {
    table: 'webhookEvents',
    content: exported.csv,
  })
  assertResponse(imported)
})

test('a player without a finish cannot win a webhook draft completed by hand', async () => {
  const admin = await login(createUser('dnf-draft-admin', 'admin'))
  const finisher = createUser('dnf-draft-finisher')
  const dnf = createUser('dnf-draft-dnf')
  const now = new Date('2030-01-17T12:00:00.000Z')
  const session = await startedSession(admin, now)
  const { map } = knownMap('dnf-draft-map')
  const game = capture(now, 2, 'turbo')
  game.start(map)
  game.throttle(1, 0, 7014)
  game.throttle(2, 1, 11772)
  game.finish(3, 1, 128811, 'checkpoint')
  game.finish(4, 0, 134294)
  game.end(5)
  const live = (await MatchManager.getAllMatches()).find(
    row => row.session === session
  )
  assert(live)
  expect(live).toMatchObject({
    status: 'draft',
    user1: null,
    user2: null,
    user1DurationMs: 134294,
    user2DurationMs: 128811,
  })
  assertResponse(
    await MatchManager.onEditMatch(admin, {
      type: 'EditMatchRequest',
      id: live.id,
      user1: finisher.id,
      user2: dnf.id,
      status: 'completed',
      winner: null,
    })
  )
  expect(
    (await MatchManager.getAllMatches()).find(row => row.id === live.id)
  ).toMatchObject({
    status: 'completed',
    winner: finisher.id,
    duration: 134294,
  })
})

test('webhook HTTP rejects unsupported counts and invalid rosters without persistence', async () => {
  const admin = await login(createUser('webhook-validation-admin', 'admin'))
  await startedSession(admin, new Date())
  const app = express()
  app.use(createWebhookRouter())
  const server = createServer(app)
  const previousToken = process.env.WEBHOOK_TOKEN
  process.env.WEBHOOK_TOKEN = 'webhook-validation-token'
  try {
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
    const address = server.address()
    assert(address && typeof address !== 'string')
    const endpoint = `http://127.0.0.1:${address.port}/api/webhook`
    capture(new Date(), 1, 'turbo').start()
    const beforeCaptures = await AdminManager.onExportCsv(admin, {
      table: 'webhookCaptures',
    })
    const beforeEvents = await AdminManager.onExportCsv(admin, {
      table: 'webhookEvents',
    })
    assertResponse(beforeCaptures)
    assertResponse(beforeEvents)
    for (const scenario of [
      {
        totalPlayers: 3,
        players: [{ playerIndex: 0 }, { playerIndex: 1 }, { playerIndex: 2 }],
        code: 'UNSUPPORTED_PLAYER_COUNT',
      },
      { totalPlayers: 1, players: [], code: 'INVALID_ROSTER' },
      ...[-1, 0.5].map(sequence => ({
        totalPlayers: 1,
        players: [{ playerIndex: 0 }],
        sequence,
        code: 'INVALID_EVENT',
      })),
      {
        totalPlayers: 2,
        players: [{ playerIndex: 0 }, { playerIndex: 0 }],
        code: 'INVALID_ROSTER',
      },
    ]) {
      const event = {
        schemaVersion: '1.0.0',
        type: 'start',
        eventId: randomUUID(),
        sequence: 'sequence' in scenario ? scenario.sequence : 0,
        occurredAt: new Date().toISOString(),
        durationMs: 0,
        game: { gameId: randomUUID(), totalPlayers: scenario.totalPlayers },
        source: {
          pluginName: 'TM Webhooks',
          pluginVersion: '1.0.0',
          game: 'turbo',
        },
        players: scenario.players,
        map: null,
        mode: null,
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer webhook-validation-token',
          'Content-Type': 'application/json',
          event_type: event.type,
          'event-id': event.eventId,
          'event-sequence': String(event.sequence),
        },
        body: JSON.stringify(event),
      })
      expect(response.status).toBe(400)
      expect(await response.json()).toMatchObject({ code: scenario.code })
    }
    const afterCaptures = await AdminManager.onExportCsv(admin, {
      table: 'webhookCaptures',
    })
    const afterEvents = await AdminManager.onExportCsv(admin, {
      table: 'webhookEvents',
    })
    assertResponse(afterCaptures)
    assertResponse(afterEvents)
    expect(afterCaptures.csv).toBe(beforeCaptures.csv)
    expect(afterEvents.csv).toBe(beforeEvents.csv)
  } finally {
    if (previousToken === undefined) delete process.env.WEBHOOK_TOKEN
    else process.env.WEBHOOK_TOKEN = previousToken
    await new Promise<void>((resolve, reject) =>
      server.close(error => (error ? reject(error) : resolve()))
    )
  }
})

function trackMap(uid: string): Map {
  return {
    uid,
    name: uid,
    author: 'Mapper',
    environment: 'Stadium',
    type: 'Race',
    isLaps: false,
    checkpointsPerLap: 2,
    medalTimesMs: { author: 10000, gold: 12000, silver: 14000, bronze: 16000 },
  }
}

async function findTrack(uid: string, ready: (track: Track) => boolean) {
  for (let attempt = 0; attempt < 20; attempt++) {
    const track = (await TrackManager.getAllTracks()).find(t => t.uid === uid)
    if (track && ready(track)) return track
    await Bun.sleep(5)
  }
  return (await TrackManager.getAllTracks()).find(t => t.uid === uid)
}

describe('webhook-created track images', () => {
  test.serial(
    'turbo tracks get the pc platform without a map ID lookup',
    async () => {
      const admin = await login(createUser('track-image-turbo-admin', 'admin'))
      const now = new Date('2033-01-01T12:00:00.000Z')
      await startedSession(admin, now)
      fetchNextMapId.mockClear()
      const game = capture(now, 1, 'turbo')
      game.start(trackMap('track-image-turbo'))
      game.throttle(1, 0, 1000)

      const track = await findTrack('track-image-turbo', () => true)
      assert(track)
      expect(track).toMatchObject({
        game: 'turbo',
        platform: 'pc',
        mapId: null,
      })
      expect(fetchNextMapId).not.toHaveBeenCalled()
    }
  )

  test.serial(
    'next tracks store the map ID from trackmania.io and broadcast it',
    async () => {
      const admin = await login(createUser('track-image-next-admin', 'admin'))
      const now = new Date('2033-01-03T12:00:00.000Z')
      await startedSession(admin, now)
      fetchNextMapId.mockClear()
      fetchNextMapId.mockResolvedValueOnce(
        '28ccb484-72ab-40d5-bb3c-653ca554ceb0'
      )
      const game = capture(now, 1, 'next')
      game.start(trackMap('track-image-next'))
      game.throttle(1, 0, 1000)

      const track = await findTrack('track-image-next', t => t.mapId !== null)
      assert(track)
      expect(track).toMatchObject({
        game: 'next',
        platform: 'pc',
        mapId: '28ccb484-72ab-40d5-bb3c-653ca554ceb0',
      })
      expect(fetchNextMapId).toHaveBeenCalledWith('track-image-next')
      expect(broadcast).toHaveBeenCalledWith(
        'all_tracks',
        await TrackManager.getAllTracks()
      )
    }
  )

  test.serial(
    'next tracks keep a null map ID when the lookup fails',
    async () => {
      const admin = await login(
        createUser('track-image-missing-admin', 'admin')
      )
      const now = new Date('2033-01-05T12:00:00.000Z')
      await startedSession(admin, now)
      fetchNextMapId.mockClear()
      const game = capture(now, 1, 'next')
      game.start(trackMap('track-image-missing'))
      game.throttle(1, 0, 1000)

      const track = await findTrack('track-image-missing', () => true)
      assert(track)
      expect(fetchNextMapId).toHaveBeenCalledWith('track-image-missing')
      await fetchNextMapId.mock.results[0]?.value
      expect(
        (await TrackManager.getAllTracks()).find(t => t.id === track.id)
      ).toMatchObject({ platform: 'pc', mapId: null })
    }
  )
})

describe('webhook updates to known tracks', () => {
  test.serial(
    'fills empty values on a track added by link and keeps the rest',
    async () => {
      const admin = await login(createUser('track-fill-admin', 'admin'))
      const now = new Date('2033-01-07T12:00:00.000Z')
      await startedSession(admin, now)
      const linked = TrackSource.create({
        game: 'turbo',
        platform: 'ps4',
        level: 'custom',
        uid: 'track-fill-turbo',
        name: '022',
        author: 'Linked author',
        goldMedalMs: 13000,
      })
      const game = capture(now, 1, 'turbo')
      game.start({
        ...trackMap('track-fill-turbo'),
        isLaps: true,
        totalLaps: 3,
        medalTimesMs: { author: 0, gold: 12000, silver: 14000, bronze: 16000 },
      })
      game.throttle(1, 0, 1000)

      const track = await findTrack(
        'track-fill-turbo',
        t => t.checkpointsPerLap !== null
      )
      expect(track).toMatchObject({
        id: linked.id,
        platform: 'ps4',
        name: '022',
        author: 'Linked author',
        environment: 'Stadium',
        mapType: 'Race',
        authorMedalMs: null,
        goldMedalMs: 13000,
        silverMedalMs: 14000,
        isLaps: true,
        totalLaps: 3,
        checkpointsPerLap: 2,
      })
      expect(
        (await TrackManager.getAllTracks()).filter(
          t => t.uid === 'track-fill-turbo'
        )
      ).toHaveLength(1)
      expect(broadcast).toHaveBeenCalledWith(
        'all_tracks',
        expect.arrayContaining([track])
      )
    }
  )

  test.serial('pads short numeric track names to three digits', async () => {
    const admin = await login(createUser('track-name-admin', 'admin'))
    const now = new Date('2033-01-11T12:00:00.000Z')
    await startedSession(admin, now)
    const game = capture(now, 1, 'turbo')
    game.start({ ...trackMap('track-name-turbo'), name: '7' })
    game.throttle(1, 0, 1000)

    expect(await findTrack('track-name-turbo', () => true)).toMatchObject({
      name: '007',
    })
  })

  test.serial('classifies Nadeo turbo tracks by campaign number', async () => {
    const admin = await login(createUser('track-campaign-admin', 'admin'))
    const now = new Date('2033-01-13T12:00:00.000Z')
    await startedSession(admin, now)
    const campaign = capture(now, 1, 'turbo')
    campaign.start({
      ...trackMap('track-campaign-turbo'),
      name: '094',
      author: 'Nadeo',
    })
    campaign.throttle(1, 0, 1000)
    const community = capture(now, 1, 'turbo')
    community.start({ ...trackMap('track-community-turbo'), name: '095' })
    community.throttle(1, 0, 1000)

    expect(await findTrack('track-campaign-turbo', () => true)).toMatchObject({
      name: '094',
      level: 'blue',
    })
    expect(await findTrack('track-community-turbo', () => true)).toMatchObject({
      name: '095',
      level: 'custom',
    })
  })

  test.serial(
    'links Nadeo turbo tracks to the unlinked campaign track',
    async () => {
      const admin = await login(createUser('track-link-admin', 'admin'))
      const now = new Date('2033-01-15T12:00:00.000Z')
      await startedSession(admin, now)
      const seeded = TrackSource.create({
        game: 'turbo',
        level: 'black',
        name: '163',
      })
      const game = capture(now, 1, 'turbo')
      game.start({
        ...trackMap('track-link-turbo'),
        name: '163',
        author: 'Nadeo',
      })
      game.throttle(1, 0, 1000)

      expect(await findTrack('track-link-turbo', () => true)).toMatchObject({
        id: seeded.id,
        level: 'black',
        author: 'Nadeo',
      })
      expect(
        (await TrackManager.getAllTracks()).filter(
          t => t.game === 'turbo' && t.name === '163'
        )
      ).toHaveLength(1)
    }
  )

  test.serial(
    'restores a deleted track instead of creating a duplicate',
    async () => {
      const admin = await login(createUser('track-restore-admin', 'admin'))
      const now = new Date('2033-01-17T12:00:00.000Z')
      await startedSession(admin, now)
      const deleted = TrackSource.create({
        game: 'turbo',
        uid: 'track-restore-turbo',
        name: 'Old name',
        authorMedalMs: 9000,
        deletedAt: now,
      })
      const game = capture(now, 1, 'turbo')
      expect(
        game.start({
          ...trackMap('track-restore-turbo'),
          medalTimesMs: {
            author: 0,
            gold: 12000,
            silver: 14000,
            bronze: 16000,
          },
        })
      ).toBe('Stored')
      game.throttle(1, 0, 1000)

      const track = await findTrack('track-restore-turbo', () => true)
      expect(track).toMatchObject({
        id: deleted.id,
        name: 'track-restore-turbo',
        authorMedalMs: 9000,
        goldMedalMs: 12000,
        deletedAt: null,
      })
      expect(
        (await TrackManager.getAllTracks()).filter(
          t => t.uid === 'track-restore-turbo'
        )
      ).toHaveLength(1)
    }
  )

  test.serial(
    'a planned lap on a deleted track still takes the capture',
    async () => {
      const driver = createUser('track-restore-latch', 'admin')
      const socket = await login(driver)
      const now = new Date('2033-01-18T12:00:00.000Z')
      const session = await startedSession(socket, now)
      const { map, track } = knownMap('track-restore-latch-turbo')
      await planLap(
        socket,
        'restore-latch-lap',
        driver.id,
        session,
        track.id,
        new Date(1)
      )
      TrackSource.update(track.id, { deletedAt: now })

      const game = capture(now, 1, 'turbo')
      game.start(map)

      expect(
        (await TimeEntryManager.getAllTimeEntries()).find(
          row => row.id === 'restore-latch-lap'
        )
      ).toMatchObject({ status: 'in_progress', webhookCapture: game.id })
      expect(TrackSource.getActiveById(track.id)).toBeDefined()
    }
  )

  test.serial(
    'restores a deleted unlinked campaign track by name',
    async () => {
      const admin = await login(createUser('track-relink-admin', 'admin'))
      const now = new Date('2033-01-19T12:00:00.000Z')
      await startedSession(admin, now)
      const deleted = TrackSource.create({
        game: 'turbo',
        level: 'black',
        name: '164',
        deletedAt: now,
      })
      const game = capture(now, 1, 'turbo')
      game.start({
        ...trackMap('track-relink-turbo'),
        name: '164',
        author: 'Nadeo',
      })
      game.throttle(1, 0, 1000)

      expect(await findTrack('track-relink-turbo', () => true)).toMatchObject({
        id: deleted.id,
        deletedAt: null,
      })
      expect(
        (await TrackManager.getAllTracks()).filter(
          t => t.game === 'turbo' && t.name === '164'
        )
      ).toHaveLength(1)
    }
  )

  test.serial('stores unknown medal times as empty', async () => {
    const admin = await login(createUser('track-medal-admin', 'admin'))
    const now = new Date('2033-01-09T12:00:00.000Z')
    await startedSession(admin, now)
    const game = capture(now, 1, 'turbo')
    game.start({
      ...trackMap('track-medal-turbo'),
      medalTimesMs: { author: 0, gold: 0, silver: 14000, bronze: 16000 },
    })
    game.throttle(1, 0, 1000)

    expect(await findTrack('track-medal-turbo', () => true)).toMatchObject({
      authorMedalMs: null,
      goldMedalMs: null,
      silverMedalMs: 14000,
    })
  })
})

test('track CSV round trips preserve webhook UIDs and metadata', async () => {
  const admin = await login(createUser('track-csv-admin', 'admin'))
  assertResponse(
    await AdminManager.onImportCsv(admin, {
      table: 'tracks',
      content:
        'id,game,name,uid,level,author\ntrack-csv-map,turbo,CSV map,track-csv-uid,custom,Mapper',
    })
  )
  const before = await TrackManager.getAllTracks()
  const exported = await AdminManager.onExportCsv(admin, { table: 'tracks' })
  assertResponse(exported)
  assertResponse(
    await AdminManager.onImportCsv(admin, {
      table: 'tracks',
      content: exported.csv,
    })
  )
  const after = await TrackManager.getAllTracks()
  expect(after).toHaveLength(before.length)
  for (const track of before) {
    const { updatedAt, ...expected } = track
    expect(after.find(row => row.id === track.id)).toMatchObject(expected)
  }
})

for (const sourceGame of ['turbo', 'next'] satisfies Source['game'][]) {
  for (const totalPlayers of [1, 2]) {
    test(`${sourceGame} ${totalPlayers}-player entries derive missing-start progress and preserve edits`, async () => {
      const admin = await login(
        createUser(`progress-${sourceGame}-${totalPlayers}`, 'admin')
      )
      const now = new Date(
        `2031-01-${(sourceGame === 'turbo' ? 14 : 16) + totalPlayers}T12:00:00.000Z`
      )
      const session = await startedSession(admin, now)
      const game = capture(now, totalPlayers, sourceGame)
      const read = async () => {
        if (totalPlayers === 1) {
          const row = (await TimeEntryManager.getAllTimeEntries()).find(
            row => row.session === session
          )
          assert(row)
          return {
            id: row.id,
            status: row.status,
            durations: [row.duration],
            chugs: [row.chugDurationMs],
            track: row.track,
          }
        }
        const row = (await MatchManager.getAllMatches()).find(
          row => row.session === session
        )
        assert(row)
        return {
          id: row.id,
          status: row.status,
          durations: [row.user1DurationMs, row.user2DurationMs],
          chugs: [row.user1ChugDurationMs, row.user2ChugDurationMs],
          track: row.track,
        }
      }
      const edit = async (duration: number, status: 'draft' | 'completed') => {
        const { id } = await read()
        if (totalPlayers === 1)
          assertResponse(
            await TimeEntryManager.onEditTimeEntry(admin, {
              type: 'EditTimeEntryRequest',
              id,
              duration,
              status,
            })
          )
        else
          assertResponse(
            await MatchManager.onEditMatch(admin, {
              type: 'EditMatchRequest',
              id,
              user1DurationMs: duration,
              status,
            })
          )
      }
      capture(now, totalPlayers, sourceGame).end(0)
      expect(
        (await TimeEntryManager.getAllTimeEntries()).some(
          row => row.session === session
        )
      ).toBe(false)
      expect(
        (await MatchManager.getAllMatches()).some(
          row => row.session === session
        )
      ).toBe(false)
      game.throttle(1, 0, 1234)
      expect(await read()).toMatchObject({
        status: 'in_progress',
        durations: totalPlayers === 1 ? [1234] : [1234, null],
        chugs: totalPlayers === 1 ? [1234] : [1234, null],
      })
      const beforeEnd = await read()
      game.end(20)
      expect(await read()).toEqual(beforeEnd)
      game.finish(3, 0, 20000, 'checkpoint')
      expect((await read()).durations[0]).toBe(20000)
      game.finish(8, 0, 90544, 'lap')
      expect((await read()).durations[0]).toBe(90544)
      game.finish(5, 0, 40000, 'checkpoint')
      game.finish(9, 0, 80000, 'respawn')
      expect((await read()).durations[0]).toBe(90544)
      game.finish(10, 0, 100000, 'respawn')
      expect(await read()).toMatchObject({ status: 'in_progress' })
      expect((await read()).durations[0]).toBe(100000)
      if (totalPlayers === 2) {
        game.finish(11, 1, 50000, 'lap')
        expect((await read()).durations).toEqual([100000, 50000])
      }
      const map: Map = {
        uid: `late-start-${sourceGame}-${totalPlayers}`,
        name: 'Late start',
        author: 'Mapper',
        environment: 'Stadium',
        type: 'Race',
        isLaps: true,
        totalLaps: 3,
        checkpointsPerLap: 2,
        medalTimesMs: {
          author: 10000,
          gold: 12000,
          silver: 14000,
          bronze: 16000,
        },
      }
      game.finish(21, 0, 95000)
      expect(await read()).toMatchObject({ status: 'draft' })
      expect((await read()).durations[0]).toBe(95000)
      const beforeStart = await read()
      game.start(map)
      const afterStart = await read()
      assert(afterStart.track)
      expect(afterStart).toEqual({ ...beforeStart, track: afterStart.track })
      game.finish(22, 0, 200000, 'lap')
      game.finish(23, 0, 94000)
      expect((await read()).durations[0]).toBe(95000)
      await edit(95500, 'draft')
      game.finish(24, 0, 300000, 'respawn')
      if (totalPlayers === 2) {
        game.finish(25, 1, 120000)
        expect((await read()).durations).toEqual([95500, 120000])
      }
      expect((await read()).durations[0]).toBe(95500)
      await edit(95500, 'completed')
      const completed = await read()
      expect(completed.status).toBe('completed')
      game.throttle(26, totalPlayers - 1, 2222)
      game.finish(27, totalPlayers - 1, 400000)
      expect(await read()).toEqual(completed)
    })
  }
}

for (const [sourceGame, fixture] of [
  ['turbo', turboEvents],
  ['next', nextEvents],
] satisfies [Source['game'], unknown[]][]) {
  test(`${sourceGame} develop fixtures deduplicate and reconstruct sequence order`, async () => {
    const admin = await login(
      createUser(`develop-contract-${sourceGame}`, 'admin')
    )
    const now = new Date(
      sourceGame === 'turbo' ? '2032-01-01T12:00:00Z' : '2032-01-02T12:00:00Z'
    )
    const session = await startedSession(admin, now)
    const events = fixture.map(value => {
      assert(isWebhookEvent(value))
      return value
    })
    const start = events.find(event => event.type === 'start')
    assert(start?.type === 'start')
    const send = (event: Event) =>
      WebhookManager.receive(event, JSON.stringify(event), now)
    const entries = async () => {
      const laps = (await TimeEntryManager.getAllTimeEntries()).filter(
        row => row.session === session
      )
      const matches = (await MatchManager.getAllMatches()).filter(
        row => row.session === session
      )
      return { laps, matches }
    }
    send(start)
    expect(await entries()).toEqual({ laps: [], matches: [] })
    const end = events.find(event => event.type === 'end')
    assert(end)
    send(end)
    expect(await entries()).toEqual({ laps: [], matches: [] })
    const playerEvents = events.filter(
      event => event.type !== 'start' && event.type !== 'end'
    )
    for (const event of [...playerEvents].reverse()) {
      send(event)
      expect(send(event)).toBe('Duplicate ignored')
    }
    expect(
      WebhookSource.getEvents(start.game.gameId).map(row => row.sequence)
    ).toEqual(events.map(event => event.sequence))
    const rows = await entries()
    if (sourceGame === 'turbo') {
      expect(rows.laps).toHaveLength(1)
      expect(rows.laps[0]).toMatchObject({
        duration: 28000,
        chugDurationMs: 125,
        status: 'draft',
      })
      expect(rows.matches).toHaveLength(0)
    } else {
      expect(rows.matches).toHaveLength(1)
      expect(rows.matches[0]).toMatchObject({
        user1DurationMs: 41000,
        user2DurationMs: 12000,
        user1ChugDurationMs: 150,
        user2ChugDurationMs: null,
        status: 'draft',
      })
      expect(rows.laps).toHaveLength(0)
    }
    const progress = playerEvents[0]
    assert(progress)
    assert.throws(
      () => send({ ...progress, durationMs: progress.durationMs + 1 }),
      { code: 'EVENT_CONFLICT' }
    )
    assert.throws(() => send({ ...progress, eventId: randomUUID() }), {
      code: 'SEQUENCE_CONFLICT',
    })
    expect(await entries()).toEqual(rows)
    expect(WebhookSource.getEvents(start.game.gameId)).toHaveLength(
      events.length
    )

    const partialId = randomUUID()
    for (const event of [...playerEvents].reverse()) {
      const partial = {
        ...event,
        eventId: randomUUID(),
        game: { ...event.game, gameId: partialId },
        sequence: event.sequence - 1,
      }
      send(partial)
      expect(send(partial)).toBe('Duplicate ignored')
    }
    expect(WebhookSource.getEvents(partialId).map(row => row.sequence)).toEqual(
      playerEvents.map(event => event.sequence - 1)
    )
    const partialRows = await entries()
    if (sourceGame === 'turbo') {
      expect(partialRows.laps).toHaveLength(2)
      for (const row of partialRows.laps)
        expect(row).toMatchObject({
          duration: 28000,
          chugDurationMs: 125,
          status: 'draft',
        })
    } else {
      expect(partialRows.matches).toHaveLength(2)
      for (const row of partialRows.matches)
        expect(row).toMatchObject({
          user1DurationMs: 41000,
          user2DurationMs: 12000,
          user1ChugDurationMs: 150,
          status: 'draft',
        })
    }
  })
}

describe('moving recordings between entries', () => {
  async function recordingSession(name: string, date: string) {
    const admin = createUser(`${name}-admin`, 'admin')
    const socket = await login(admin)
    const now = new Date(date)
    const session = await startedSession(socket, now)
    return { admin, socket, now, session }
  }

  function playLap(now: Date, map: Map, finish: number, chug: number) {
    const game = capture(now, 1, 'turbo')
    game.start(map)
    game.throttle(1, 0, chug)
    game.finish(2, 0, finish)
    game.end(3)
    return game.id
  }

  function playMatch(now: Date, map: Map, first: number, second: number) {
    const game = capture(now, 2, 'turbo')
    game.start(map)
    game.throttle(1, 0, 400)
    game.throttle(2, 1, 900)
    game.finish(3, 0, first)
    game.finish(4, 1, second)
    game.end(5)
    return game.id
  }

  test('a deleted run moves onto the driver lap with its track and times', async () => {
    const { socket, now, session } = await recordingSession(
      'recording-lap',
      '2036-03-01T18:00:00Z'
    )
    const driver = createUser('recording-lap-driver')
    const { map, track } = knownMap('recording-lap-played')
    const wrongTrack = knownMap('recording-lap-wrong').track
    const recording = playLap(now, map, 108710, 8933)
    const stray = TimeEntrySource.findByCapture(recording)
    assert(stray)
    assertResponse(
      await TimeEntryManager.onEditTimeEntry(socket, {
        type: 'EditTimeEntryRequest',
        id: stray.id,
        deletedAt: new Date(),
      })
    )
    await planLap(
      socket,
      'recording-lap-target',
      driver.id,
      session,
      wrongTrack.id,
      now
    )

    const listed = await RecordingManager.onGetRecordings(socket, {
      type: 'RecordingsRequest',
      session,
    })
    assertResponse(listed)
    expect(listed.recordings).toHaveLength(1)
    expect(listed.recordings[0]).toMatchObject({
      id: recording,
      totalPlayers: 1,
      track: track.id,
      times: [{ finishDurationMs: 108710, chugDurationMs: 8933 }],
      holder: { kind: 'timeEntry', entry: { id: stray.id } },
    })
    expect(listed.recordings[0].holder?.entry.deletedAt).toBeInstanceOf(Date)

    assertResponse(
      await RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording,
        target: { kind: 'timeEntry', id: 'recording-lap-target' },
      })
    )
    expect(
      (await TimeEntryManager.getAllTimeEntries()).find(
        row => row.id === 'recording-lap-target'
      )
    ).toMatchObject({
      user: driver.id,
      track: track.id,
      status: 'completed',
      webhookCapture: recording,
      duration: 108710,
      chugDurationMs: 8933,
    })
    const strayAfter = TimeEntrySource.findById(stray.id)
    expect(strayAfter?.deletedAt).toBeInstanceOf(Date)
    expect(strayAfter?.webhookCapture).toBeNull()
    expect(broadcast).toHaveBeenCalledWith(
      'all_time_entries',
      await TimeEntryManager.getAllTimeEntries()
    )
  })

  test('moving onto an entry with its own recording swaps the two', async () => {
    const { socket, now, session } = await recordingSession(
      'recording-swap',
      '2036-03-02T18:00:00Z'
    )
    const [first, second] = [1, 2].map(i =>
      createUser(`recording-swap-driver-${i}`)
    )
    const { map } = knownMap('recording-swap-played')
    const firstRecording = playLap(now, map, 50000, 3000)
    const secondRecording = playLap(now, map, 60000, 4000)
    const rows = [firstRecording, secondRecording].map(id => {
      const row = TimeEntrySource.findByCapture(id)
      assert(row)
      return row
    })
    for (const [index, user] of [first, second].entries())
      assertResponse(
        await TimeEntryManager.onEditTimeEntry(socket, {
          type: 'EditTimeEntryRequest',
          id: rows[index].id,
          user: user.id,
          status: 'completed',
        })
      )

    assertResponse(
      await RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording: firstRecording,
        target: { kind: 'timeEntry', id: rows[1].id },
      })
    )
    const entries = (await TimeEntryManager.getAllTimeEntries()).filter(
      row => row.session === session
    )
    expect(entries).toHaveLength(2)
    expect(entries.find(row => row.id === rows[1].id)).toMatchObject({
      user: second.id,
      webhookCapture: firstRecording,
      duration: 50000,
      chugDurationMs: 3000,
      status: 'completed',
    })
    expect(entries.find(row => row.id === rows[0].id)).toMatchObject({
      user: first.id,
      webhookCapture: secondRecording,
      duration: 60000,
      chugDurationMs: 4000,
      status: 'completed',
    })
  })

  async function startCup(prefix: string, date: string) {
    const players = ['a', 'b', 'c', 'd'].map((suffix, index) =>
      createUser(`${prefix}-${suffix}`, index === 0 ? 'admin' : 'user')
    )
    const socket = await login(players[0])
    const now = new Date(date)
    const session = await createSession(
      socket,
      players.map(({ id }) => ({ user: id, response: 'yes' }))
    )
    assertResponse(
      await SessionManager.onEditSession(socket, {
        type: 'EditSessionRequest',
        id: session.id,
        date: now,
      })
    )
    const planned = knownMap(`${prefix}-planned`).track
    const { map, track: played } = knownMap(`${prefix}-played`)
    const config: TournamentConfig = {
      session: session.id,
      owner: players[0].id,
      previewVisibility: 'visible',
      groupsCount: 1,
      advancementCount: 2,
      eliminationType: 'single',
      stageTracks: {},
      tieBreakerTrack: planned.id,
    }
    for (const stage of getTournamentStages(config, players.length))
      config.stageTracks[stage] = [planned.id]
    const draft = await TournamentManager.onCreate(socket, {
      session: session.id,
    })
    assertResponse(draft)
    assert(draft.details?.configKey)
    const saved = await TournamentManager.onUpdate(socket, {
      config,
      configKey: draft.details.configKey,
    })
    assertResponse(saved)
    assert(saved.details?.previewKey)
    const started = await TournamentManager.onStart(socket, {
      session: session.id,
      previewKey: saved.details.previewKey,
    })
    assertResponse(started)
    return { players, socket, now, session, planned, map, played, started }
  }

  test('a stray match recording replaces a tournament fixture result', async () => {
    const { socket, now, session, planned, map, played, started } =
      await startCup('recording-cup', '2036-03-03T18:00:00Z')
    const fixture = started.details?.matches.find(
      match => match.stage === 'group'
    )
    assert(fixture?.user1 && fixture.user2)
    assertResponse(
      await MatchManager.onEditMatch(socket, {
        type: 'EditMatchRequest',
        id: fixture.id,
        status: 'completed',
        winner: fixture.user2,
      })
    )
    const match = (id: string) =>
      TournamentManager.getDetails(session.id)?.matches.find(
        row => row.id === id
      )

    const recording = playMatch(now, map, 134294, 128811)
    const stray = MatchSource.findByCapture(recording)
    assert(stray)
    expect(stray).toMatchObject({ status: 'draft', user1: null })

    assertResponse(
      await RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording,
        target: { kind: 'match', id: fixture.id },
      })
    )
    expect(match(fixture.id)).toMatchObject({
      track: played.id,
      status: 'completed',
      winner: fixture.user2,
      webhookCapture: recording,
      user1DurationMs: 134294,
      user2DurationMs: 128811,
      user1ChugDurationMs: 400,
      user2ChugDurationMs: 900,
      tournament: fixture.tournament,
    })
    const strayAfter = MatchSource.findById(stray.id)
    expect(strayAfter?.deletedAt).toBeInstanceOf(Date)
    expect(strayAfter?.webhookCapture).toBeNull()

    assertResponse(
      await MatchManager.onCreateMatch(socket, {
        type: 'CreateMatchRequest',
        user1: fixture.user1,
        user2: fixture.user2,
        track: planned.id,
        session: session.id,
      })
    )
    const standalone = MatchSource.getStandaloneBySession(session.id).find(
      row => row.track === planned.id
    )?.id
    assert(standalone)
    assertResponse(
      await RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording,
        target: { kind: 'match', id: standalone },
      })
    )
    expect(match(fixture.id)).toMatchObject({
      status: 'planned',
      winner: null,
      webhookCapture: null,
      user1DurationMs: null,
    })
    expect(MatchSource.findById(standalone)).toMatchObject({
      status: 'completed',
      winner: fixture.user2,
      track: played.id,
      webhookCapture: recording,
    })
  })

  test('a move that would change a played final is rolled back', async () => {
    const {
      players: [a, b, c, d],
      socket,
      now,
      session,
      map,
      started,
    } = await startCup('recording-rollback', '2036-03-06T18:00:00Z')
    const wins = new Map([
      [a.id, 3],
      [b.id, 2],
      [c.id, 1],
      [d.id, 0],
    ])
    const group =
      started.details?.matches.filter(match => match.stage === 'group') ?? []
    for (const row of group) {
      assert(row.user1 && row.user2)
      assertResponse(
        await MatchManager.onEditMatch(socket, {
          type: 'EditMatchRequest',
          id: row.id,
          status: 'completed',
          winner:
            (wins.get(row.user1) ?? 0) > (wins.get(row.user2) ?? 0)
              ? row.user1
              : row.user2,
        })
      )
    }
    const match = (id: string) =>
      TournamentManager.getDetails(session.id)?.matches.find(
        row => row.id === id
      )
    const final = TournamentManager.getDetails(session.id)?.matches.find(
      row => row.stage === 'final'
    )
    assert(final?.user1 && final.user2)
    assertResponse(
      await MatchManager.onEditMatch(socket, {
        type: 'EditMatchRequest',
        id: final.id,
        status: 'completed',
        winner: final.user1,
      })
    )
    const decided = group.find(
      row =>
        [row.user1, row.user2].includes(b.id) &&
        [row.user1, row.user2].includes(c.id)
    )
    assert(decided)
    const cFirst = decided.user1 === c.id
    const recording = playMatch(
      now,
      map,
      cFirst ? 1000 : 2000,
      cFirst ? 2000 : 1000
    )
    const stray = MatchSource.findByCapture(recording)
    assert(stray)

    await assert.rejects(
      RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording,
        target: { kind: 'match', id: decided.id },
      })
    )
    expect(MatchSource.findById(stray.id)).toMatchObject({
      deletedAt: null,
      webhookCapture: recording,
    })
    expect(match(decided.id)).toMatchObject({
      status: 'completed',
      winner: b.id,
      webhookCapture: null,
    })
    expect(match(final.id)).toMatchObject({
      status: 'completed',
      user1: final.user1,
      user2: final.user2,
    })
  })

  test('recordings held in another session are not offered or moved', async () => {
    const { socket, now, session } = await recordingSession(
      'recording-elsewhere',
      '2036-03-07T18:00:00Z'
    )
    const other = await startedSession(socket, new Date('2036-03-08T18:00:00Z'))
    const driver = createUser('recording-elsewhere-driver')
    const { map, track } = knownMap('recording-elsewhere-played')
    const recording = playLap(now, map, 30000, 1500)
    const held = TimeEntrySource.findByCapture(recording)
    assert(held)
    assertResponse(
      await TimeEntryManager.onEditTimeEntry(socket, {
        type: 'EditTimeEntryRequest',
        id: held.id,
        session: other,
      })
    )
    await planLap(
      socket,
      'recording-elsewhere-lap',
      driver.id,
      session,
      track.id,
      now
    )

    const listed = await RecordingManager.onGetRecordings(socket, {
      type: 'RecordingsRequest',
      session,
    })
    assertResponse(listed)
    expect(listed.recordings).toHaveLength(0)
    await assert.rejects(
      RecordingManager.onMoveRecording(socket, {
        type: 'MoveRecordingRequest',
        recording,
        target: { kind: 'timeEntry', id: 'recording-elsewhere-lap' },
      }),
      { message: loc.no.recording.error.session }
    )
    expect(TimeEntrySource.findById(held.id)).toMatchObject({
      session: other,
      deletedAt: null,
      webhookCapture: recording,
    })
  })

  test('moves are limited to moderators and compatible entries', async () => {
    const { socket, now, session } = await recordingSession(
      'recording-rules',
      '2036-03-04T18:00:00Z'
    )
    const driver = createUser('recording-rules-driver')
    const driverSocket = await login(driver)
    const { map, track } = knownMap('recording-rules-played')
    const recording = playLap(now, map, 40000, 2000)
    const matchRecording = playMatch(now, map, 41000, 42000)
    const other = await startedSession(socket, new Date('2036-03-05T18:00:00Z'))
    await planLap(
      socket,
      'recording-rules-lap',
      driver.id,
      session,
      track.id,
      now
    )
    await planLap(
      socket,
      'recording-rules-other',
      driver.id,
      other,
      track.id,
      now
    )
    const own = TimeEntrySource.findByCapture(recording)
    assert(own)
    const move = (
      s: TypedSocket,
      id: string,
      target: { kind: 'timeEntry' | 'match'; id: string }
    ) =>
      RecordingManager.onMoveRecording(s, {
        type: 'MoveRecordingRequest',
        recording: id,
        target,
      })

    await assert.rejects(
      move(driverSocket, recording, {
        kind: 'timeEntry',
        id: 'recording-rules-lap',
      })
    )
    await assert.rejects(
      RecordingManager.onGetRecordings(driverSocket, {
        type: 'RecordingsRequest',
        session,
      })
    )
    await assert.rejects(
      move(socket, matchRecording, {
        kind: 'timeEntry',
        id: 'recording-rules-lap',
      }),
      { message: loc.no.recording.error.players }
    )
    await assert.rejects(
      move(socket, recording, {
        kind: 'timeEntry',
        id: 'recording-rules-other',
      }),
      { message: loc.no.recording.error.session }
    )
    await assert.rejects(
      move(socket, recording, { kind: 'timeEntry', id: own.id }),
      { message: loc.no.recording.error.same }
    )
    expect(TimeEntrySource.findByCapture(recording)).toMatchObject({
      id: own.id,
      deletedAt: null,
    })
    expect(TimeEntrySource.findById('recording-rules-lap')).toMatchObject({
      status: 'planned',
      webhookCapture: null,
    })
  })
})
