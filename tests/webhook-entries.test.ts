import loc from '@common/locale/locales'
import type { CreateMatch } from '@common/models/match'
import type { CreateTrack } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getSessionQueue } from '@common/utils/activeEntry'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import WebhookManager from '../backend/src/managers/webhook.manager'
import { isWebhookEvent } from '../backend/src/models/webhook'
import type {
  EndEvent,
  Event,
  StartEvent,
} from '../backend/src/models/webhook.generated'
import type { TypedSocket } from '../backend/src/server'
import { json, serve } from './downloads'
import nextFixture from './fixtures/webhook-next.json'
import turboFixture from './fixtures/webhook-turbo.json'
import { setupHttp, webhook } from './http'
import { broadcast, latest } from './setup'
import * as api from './utils'

const request = setupHttp()
const findTrack = (id: string) => latest('all_tracks').find(t => t.id === id)

let sessionDay = 0
async function startSessionToday(players: UserInfo[] = []) {
  const now = new Date(Date.UTC(2035, 1, ++sessionDay, 12))
  setSystemTime(now)
  const owner = await api.createUser(`webhook-${sessionDay}`, 'admin')
  const socket = await api.login(owner)
  const session = await api.createSession(socket, players, now)
  const { value } = await api.createToken(socket)
  const send = async (event: Event, conflict?: string) => {
    const response = await webhook(request, value, event)
    expect(response.status).toBe(conflict ? 409 : 204)
    if (conflict)
      expect(await response.json()).toMatchObject({ code: conflict })
  }
  const laps = () =>
    latest('all_time_entries').filter(l => l.session === session)
  const matches = () => latest('all_matches').filter(m => m.session === session)
  return { session, send, laps, matches, socket, user: owner.id }
}

function recording(fixture: unknown[]) {
  assert(fixture.every(isWebhookEvent))
  const rows = fixture.toSorted((a, b) => a.sequence - b.sequence)
  const start = rows.find(row => row.type === 'start')
  const throttle = rows.find(row => row.type === 'first_throttle')
  const checkpoint = rows.find(row => row.type === 'checkpoint')
  const finish = rows.find(row => row.type === 'finish')
  const end = rows.find(row => row.type === 'end')
  assert(start?.map && throttle && checkpoint && finish && end)
  return {
    rows,
    start: { ...start, map: start.map },
    throttle,
    checkpoint,
    finish,
    end,
  }
}

const turbo = recording(turboFixture)
const next = recording(nextFixture)

function capture(
  send: (event: Event) => Promise<void>,
  game: Event['source']['game'] = 'turbo'
) {
  const id = Bun.randomUUIDv7()
  async function post(row: Event) {
    const event: Event = {
      ...row,
      game: { ...row.game, gameId: id },
      source: { ...row.source, game },
      eventId: Bun.randomUUIDv7(),
    }
    await send(event)
    return event
  }
  return { id, post }
}

async function replayAndCheckExport(run: typeof turbo, omit?: Event) {
  const client = await startSessionToday()
  const { send, socket } = client
  const { start, rows } = run
  for (const row of rows.toReversed()) if (row !== omit) await send(row)
  await send(start)
  const table = start.game.totalPlayers === 1 ? 'timeEntries' : 'matches'
  const exported = await AdminManager.onExportCsv(socket, { table })
  api.assertResponse(exported)
  expect(exported.csv).not.toContain('webhookCapture')

  return client
}

test('out-of-order Turbo retries and late events preserve a manual lap correction', async () => {
  const download = serve({})
  const { send, laps } = await replayAndCheckExport(turbo, turbo.throttle)
  expect(download).not.toHaveBeenCalled()
  await send({ ...turbo.checkpoint, durationMs: 1 }, 'EVENT_CONFLICT')
  await send(
    { ...turbo.checkpoint, eventId: Bun.randomUUIDv7() },
    'SEQUENCE_CONFLICT'
  )
  const player = await api.createUser('turbo-driver')
  const socket = await api.login(player)
  const entries = laps()
  expect(entries).toMatchObject([
    { duration: 28000, chugDurationMs: null, status: 'draft' },
  ])
  const id = entries[0].id
  await api.editLap(socket, { id, duration: 28010 })
  await send(turbo.throttle)
  expect(laps()).toMatchObject([
    { duration: 28010, chugDurationMs: 125, status: 'draft', user: null },
  ])
  await api.editLap(socket, { id, user: player.id, status: 'completed' })
  const peer = await api.createUser('turbo-peer')
  await assert.rejects(
    api.editLap(await api.login(peer), { id, duration: 1 }),
    api.denied
  )
  await assert.rejects(api.editLap(socket, { id, user: peer.id }), api.denied)
  expect(laps()).toMatchObject([
    { user: player.id, status: 'completed', duration: 28010 },
  ])
  await api.editLap(socket, { id, deletedAt: new Date() })
  await assert.rejects(api.editLap(socket, { id, duration: 42000 }), {
    message: loc.no.error.messages.not_in_db(id),
  })
})

test('Next retries preserve finish times, sectors and the private capture link', async () => {
  const endpoint = 'https://trackmania.io/api/map/'
  const download = serve({ [endpoint]: json({ mapId: 'next-id' }) })
  const { matches, socket, user, send } = await replayAndCheckExport(next)
  expect(matches()).toMatchObject([
    {
      user1DurationMs: 41000,
      user2DurationMs: 12000,
      user1ChugDurationMs: 150,
      status: 'draft',
    },
  ])
  expect(download).toHaveBeenCalledWith(endpoint + next.start.map.uid)
  const { id } = matches()[0]
  const other = await api.createUser('webhook-peer')
  const complete = (actor = socket) =>
    api.editMatch(actor, {
      id,
      user1: user,
      user2: other.id,
      status: 'completed',
      winner: null,
    })
  await assert.rejects(complete(await api.login(other)), api.denied)
  await complete()
  expect(matches()).toMatchObject([
    { winner: user, duration: 41000, status: 'completed' },
  ])
  const { track } = matches()[0]
  assert(track)
  expect(findTrack(track)).toMatchObject({ mapId: 'next-id', platform: 'pc' })
  expect(
    await WebhookManager.onGetTrackSectors(socket, {
      type: 'TrackSectorsRequest',
      track,
    })
  ).toEqual({
    success: true,
    sectors: [{ sector: 0, durationMs: 12000, user: other.id }],
    bestLap: null,
  })
  const second = capture(send, 'next')
  await second.post(next.start)
  broadcast.mockClear()
  await api.importRows('matches', [{ id, webhookCapture: second.id }])
  expect(matches()[0].webhookCapture).toBe(next.start.game.gameId)
})

test('a captured DNF counts toward Lance Stroll and excludes the unfinished result', async () => {
  const { socket, user, send, matches, session } = await startSessionToday()
  const other = await api.createUser('webhook-dnf')
  const { post } = capture(send)
  await post({ ...next.start, map: { ...next.start.map, uid: 'dnf-map' } })
  await post({ ...next.finish, sequence: 1 })
  const { id, track } = matches()[0]
  const seats = { user1: user, user2: other.id, winner: user }
  await api.editMatch(socket, { id, ...seats, status: 'completed' })
  expect(matches()[0]).toMatchObject({
    user1DurationMs: 41000,
    user2DurationMs: null,
  })
  await api.importRows(
    'matches',
    Array.from({ length: 4 }, () => ({
      ...seats,
      session,
      track,
      status: 'completed',
    }))
  )
  const { stats, earned } = latest('all_achievements')
  expect(stats[user]?.results).toBe(5)
  expect(stats[other.id]?.results).toBe(4)
  expect(earned).toContainEqual({ user: other.id, type: 'lance_stroll' })
  expect(earned).not.toContainEqual({ user, type: 'lance_stroll' })
  expect(earned).not.toContainEqual({ user: other.id, type: 'noob' })
})

test('a failed Next lookup leaves the captured track without a map ID', async () => {
  const download = serve({})
  const { send } = await startSessionToday()
  const { post } = capture(send, 'next')
  const uid = 'next-missing'
  await post({ ...next.start, map: { ...next.start.map, uid } })
  await post(next.throttle)
  expect(download).toHaveBeenCalledWith('https://trackmania.io/api/map/' + uid)
  expect(latest('all_tracks').find(t => t.uid === uid)).toMatchObject({
    platform: 'pc',
    mapId: null,
  })
})

test('mismatches and late starts preserve the planned lap while a returning track gets its new author', async () => {
  const { socket, session, send, laps, matches, user } =
    await startSessionToday()
  const uid = 'planned-solo'
  const [{ id: track }] = await api.createTracks(1, { uid, name: 'Solo' })
  const [other] = await api.createTracks(1, {
    name: '164',
    level: 'black',
    author: 'Old',
    authorId: 'old',
  })
  await api.deleteTrack(socket, other.id)
  await api.postLap(socket, { session, track, user, status: 'planned' })
  const afterPlannedLap = Date.now() + 1000
  setSystemTime(afterPlannedLap)
  const late = [turbo.throttle, ...turbo.rows.filter(r => r !== turbo.throttle)]
  const wrong = {
    uid: 'wrong-track',
    name: '164',
    author: 'Nadeo',
    level: undefined,
  }
  for (const { label, rows, map, results } of [
    { label: 'wrong track', rows: turbo.rows, map: wrong, results: laps },
    {
      label: 'community track',
      rows: turbo.rows,
      map: { ...wrong, uid: 'community', name: '095', author: 'Builder' },
      results: laps,
    },
    {
      label: 'two players',
      rows: next.rows,
      map: { uid },
      results: matches,
    },
    { label: 'late start', rows: late, map: { uid }, results: laps },
  ]) {
    const { id: gameId, post } = capture(send)
    const check = <T>(value: T) => expect(value, label)
    for (const row of rows) {
      if (row.type === 'start' && row.map)
        await post({ ...row, map: { ...row.map, ...map } })
      else await post(row)
      if (row.type === 'first_throttle')
        check(
          getSessionQueue(session, matches(), laps(), undefined)
        ).toMatchObject({
          now: { source: 'webhook', entry: { webhookCapture: gameId } },
          next: [{ source: 'session', entry: { user, status: 'planned' } }],
        })
    }
    check(laps().find(l => l.user === user)).toMatchObject({
      track,
      status: 'planned',
      webhookCapture: null,
    })
    const draft = results().find(r => r.webhookCapture === gameId)
    check(draft?.status).toBe('draft')
  }
  expect(latest('all_tracks').find(t => t.uid === 'community')?.level).toBe(
    'custom'
  )
  expect(findTrack(other.id)).toMatchObject({
    uid: wrong.uid,
    author: wrong.author,
    authorId: null,
    level: 'black',
    deletedAt: null,
  })
})

test('skipping before a valid throttle releases the planned lap', async () => {
  const { session, socket, user, send, laps } = await startSessionToday()
  const uid = 'skip-map'
  const [{ id: track }] = await api.createTracks(1, { uid })
  await api.postLap(socket, { session, user, track, status: 'planned' })
  const { post } = capture(send)
  await post({ ...turbo.start, map: { ...turbo.start.map, uid } })
  expect(laps()[0].status).toBe('in_progress')
  await post({ ...turbo.throttle, durationMs: 99 })
  await post({ ...turbo.finish, sequence: 2, durationMs: 0 })
  await post({ ...turbo.end, sequence: 3 })
  expect(laps()).toMatchObject([
    { user, track, status: 'planned', webhookCapture: null },
  ])
})

test('a planned lap survives a competing capture, sets records after late throttle and resets after a rival DNF', async () => {
  const { session, socket, user, send, laps } = await startSessionToday()
  const { start, throttle, checkpoint, finish, end } = turbo
  const lap = turbo.rows.find(row => row.type === 'lap')
  const respawn = turbo.rows.find(row => row.type === 'respawn')
  assert(lap && respawn)
  const uid = 'planned-map'
  const [{ id: track }] = await api.createTracks(1, {
    uid,
    name: 'Linked',
    game: 'turbo',
    author: 'Original',
  })
  await api.importRows('timeEntries', [
    { id: 'planned-lap', user, session, track, status: 'planned' },
  ])
  const signups = () =>
    latest('all_sessions').find(s => s.id === session)?.signups
  const ranked = () => latest('all_rankings').some(row => row.user === user)
  expect(signups()).toEqual([])
  expect(ranked()).toBe(false)
  const medalTimesMs = { ...start.map.medalTimesMs, gold: 0 }
  const begin = {
    ...start,
    map: { ...start.map, uid, checkpointsPerLap: 1, medalTimesMs },
  }
  const { id: gameId, post } = capture(send)
  await post(begin)
  expect(laps()).toMatchObject([
    { id: 'planned-lap', status: 'in_progress', webhookCapture: gameId },
  ])
  const rival = (await api.createUser('sector-rival')).id
  await api.postLap(socket, { session, user: rival, track, status: 'planned' })
  const competing = capture(send)
  await competing.post(begin)
  await competing.post({ ...finish, sequence: 1, durationMs: 900 })
  expect(
    laps().find(l => l.user === rival),
    'rival stays queued'
  ).toMatchObject({
    status: 'planned',
    webhookCapture: null,
  })
  expect(
    laps().find(l => l.webhookCapture === competing.id),
    'competing capture'
  ).toMatchObject({
    status: 'draft',
    user: null,
  })
  const planned = () => laps().find(l => l.id === 'planned-lap')
  await post(checkpoint)
  expect(planned(), 'live checkpoint').toMatchObject({
    status: 'in_progress',
    duration: checkpoint.durationMs,
  })
  const completeLap = 14500
  await post({ ...lap, durationMs: completeLap })
  await post(respawn)
  await post({ ...finish, durationMs: completeLap + 13500 })
  await post(end)
  expect(planned()?.status, 'finish before throttle').toBe('draft')
  await post(throttle)
  expect(planned(), 'late throttle').toMatchObject({
    status: 'completed',
    duration: 28000,
    chugDurationMs: 125,
    user,
    track,
  })

  expect(ranked()).toBe(true)
  expect(
    signups()
      ?.map(s => s.user.id)
      .sort()
  ).toEqual([user, rival].sort())
  expect(findTrack(track)).toMatchObject({
    author: 'Original',
    goldMedalMs: null,
    authorMedalMs: 25000,
    checkpointsPerLap: 1,
  })
  const dnf = capture(send)
  await dnf.post(begin)
  await dnf.post({ ...throttle, durationMs: 50 })
  await dnf.post({ ...checkpoint, durationMs: 4000 })
  await dnf.post({ ...end, sequence: 3 })
  expect(
    laps().find(l => l.webhookCapture === dnf.id),
    'rival DNF'
  ).toMatchObject({
    status: 'completed',
    duration: null,
    chugDurationMs: null,
    user: rival,
  })

  const records = await WebhookManager.onGetTrackSectors(socket, {
    type: 'TrackSectorsRequest',
    track,
  })
  api.assertResponse(records)
  expect(records.sectors).toEqual([
    { sector: 0, durationMs: 4000, user: rival },
    { sector: 1, durationMs: 9500, user },
  ])
  expect(records.bestLap).toEqual({ durationMs: completeLap, user })
  await api.editLap(socket, { id: 'planned-lap', status: 'planned' })
  expect(planned(), 'manual reset').toMatchObject({
    status: 'planned',
    webhookCapture: null,
    duration: null,
    chugDurationMs: null,
  })
})

async function duel(
  send: (row: Event) => Promise<void>,
  uid: string,
  secondTime: number | null
) {
  const { start, finish, end } = next
  assert(start.players.length === 2)
  const { id, post } = capture(send)
  await post({ ...start, map: { ...start.map, uid } })
  if (secondTime === null) {
    await post({ ...end, sequence: 1 })
    return { id, last: null }
  }
  await post({ ...finish, sequence: 1 })
  const current = latest('all_matches').find(m => m.webhookCapture === id)
  expect(current).toMatchObject({
    status: 'in_progress',
    user1DurationMs: finish.durationMs,
    user2DurationMs: null,
  })
  const last = await post({
    ...finish,
    sequence: 2,
    player: start.players[1],
    durationMs: secondTime,
  })
  return { id, last, end: () => post({ ...end, sequence: 3 }) }
}

test('a pinned match resets after a skip and awards the faster second seat on retry', async () => {
  const { socket, session, user, send, matches, laps } =
    await startSessionToday()
  const uid = 'pinned-map'
  const [{ id: track }] = await api.createTracks(1, { uid, name: 'Pinned' })
  const user2 = (await api.createUser('pinned-rival')).id
  await api.postLap(socket, { session, user, track, status: 'planned' })
  const { id } = await api.createMatch(socket, session, {
    track,
    user1: user,
    user2,
  })
  await api.pinEntry(socket, session, { kind: 'match', id })
  await duel(send, uid, null)
  expect(matches()).toMatchObject([
    { id, status: 'planned', webhookCapture: null },
  ])
  await api.deleteTrack(socket, track)
  const retry = await duel(send, uid, 40000)
  assert(retry.last)
  await send(retry.last)
  expect(findTrack(track)).toMatchObject({ uid, deletedAt: null })
  expect(matches()).toMatchObject([
    {
      id,
      status: 'completed',
      webhookCapture: retry.id,
      user1DurationMs: 41000,
      user2DurationMs: 40000,
      winner: user2,
    },
  ])
  await api.pinEntry(socket, session, null)
  const completed = matches()
  await retry.end()
  expect(matches()).toEqual(completed)
  expect(laps()[0].status).toBe('planned')
  await api.swapSeats(socket, id)
  expect(matches()[0]).toMatchObject({
    user1: user2,
    user2: user,
    winner: user,
    user1DurationMs: 41000,
    user2DurationMs: 40000,
  })
}, 15000)

test('captured group results can change until they determine a decided final', async () => {
  const players = await api.createUsers(['cup-a', 'cup-b', 'cup-c', 'cup-d'])
  const { session, socket, send, matches } = await startSessionToday(players)
  const uid = 'cup-map'
  const draft = await api.draftCup(socket, session, { uid })
  await assert.rejects(readBroadcast(socket, draft.matches[0].id))
  const state = () => api.getCup(socket, session)
  const started = await api.startCup(socket, draft)
  const [planned] = started.matches
  const group = () => matches().find(m => m.id === planned.id)
  const { id: webhookCapture } = await duel(send, uid, 40000)
  expect(matches()).toHaveLength(started.matches.length)
  expect(group()).toMatchObject({
    status: 'completed',
    winner: planned.user2,
    webhookCapture,
  })
  await api.swapSeats(socket, planned.id)
  expect(group()).toMatchObject({
    user1: planned.user2,
    user2: planned.user1,
    winner: planned.user1,
    user2DurationMs: 40000,
    webhookCapture,
  })
  expect((await state()).progress.groupDecided).toBe(1)
  const [winless, third] = started.participants
    .map(p => p.user)
    .filter(id => id !== planned.user1 && id !== planned.user2)
  const cyclicWins = new Map([
    [planned.user1, planned.user2],
    [planned.user2, third],
    [third, planned.user1],
  ])
  for (const m of started.matches.slice(1).filter(m => m.stage === 'group')) {
    const firstWins = m.user2 === winless || cyclicWins.get(m.user1) === m.user2
    await duel(send, uid, firstWins ? 42000 : 40000)
  }
  const laps = (await state()).tieBreakers
  expect(laps.map(l => l.required)).toEqual([true, true, true])
  const { start, finish } = turbo
  for (const i of laps.keys()) {
    const { id, post } = capture(send)
    const { now } = getSessionQueue(session, [], [], await state())
    assert(now?.kind === 'timeEntry')
    const duration = now.entry.user === planned.user1 ? 14000 : 15000 + i
    await post({ ...start, map: { ...start.map, uid } })
    await post({ ...finish, sequence: 1, durationMs: duration })
    expect(
      (await state()).tieBreakers.find(l => l.webhookCapture === id)
    ).toMatchObject({
      id: now.entry.id,
      status: 'completed',
      tieBreaker: true,
      duration,
    })
  }
  const tied = await duel(send, uid, 41000)
  const final = () => matches().find(m => m.stage === 'final')
  const match = final()
  assert(match)
  expect(match).toMatchObject({
    status: 'draft',
    webhookCapture: tied.id,
    user1DurationMs: 41000,
    user2DurationMs: 41000,
    winner: null,
  })
  expect((await state()).completed).toBe(false)
  const reset = (id: string) =>
    api.editMatch(socket, { id, status: 'planned', winner: null })
  await assert.rejects(reset(planned.id), {
    message: loc.no.tournament.downstream + 'F01',
  })
  await reset(match.id)
  expect(final()).toMatchObject({
    status: 'planned',
    webhookCapture: null,
    user1DurationMs: null,
    user2DurationMs: null,
  })
  await duel(send, uid, 42000)
  const decided = final()
  expect(decided).toMatchObject({ status: 'completed', winner: planned.user1 })
  await api.swapSeats(socket, planned.id)
  expect(group()).toMatchObject({ user1: planned.user1, winner: planned.user1 })
  expect(final()).toEqual(decided)
}, 30000)

async function readBroadcast(socket: TypedSocket, id: string) {
  const data = await WebhookManager.onGetMatchBroadcast(socket, {
    type: 'MatchBroadcastRequest',
    id,
  })
  api.assertResponse(data)
  return data
}

type Point = [lap: number, index: number, overall: number]
type SeatEvent = 'checkpoint' | 'lap' | 'respawn' | 'finish'

async function race(saved: Partial<CreateTrack> = {}) {
  const client = await startSessionToday()
  const { socket, session, user, send, matches } = client
  const uid = Bun.randomUUIDv7()
  const [{ id: track }] = await api.createTracks(1, { uid, ...saved })
  const rival = (await api.createUser(`rival-${uid}`)).id
  const { id: gameId, post } = capture(send)
  const { players } = next.start
  return {
    ...client,
    gameId,
    rival,
    track,
    plan: async () => {
      const seats = { track, user1: user, user2: rival }
      const { id } = await api.createMatch(socket, session, seats)
      await api.pinEntry(socket, session, { kind: 'match', id })
      return id
    },
    start: (map: Partial<StartEvent['map']> = {}) =>
      post({
        ...next.start,
        map: { ...next.start.map, checkpointsPerLap: 2, uid, ...map },
      }),
    throttle: (sequence: number, seat: number, durationMs: number) =>
      post({ ...next.throttle, sequence, player: players[seat], durationMs }),
    cross: (
      sequence: number,
      seat: number,
      durationMs: number,
      type: SeatEvent = 'finish',
      [lapNumber, checkpointLapIndex, checkpointIndex]: Point = [1, 2, 2]
    ) =>
      post({
        ...next.finish,
        type,
        sequence,
        durationMs,
        player: players[seat],
        checkpoint: { lapNumber, checkpointLapIndex, checkpointIndex },
      }),
    end: (sequence: number, endReason: EndEvent['endReason'] = 'completed') =>
      post({ ...next.end, sequence, durationMs: 20000, endReason }),
    match: () => matches()[0],
    read: () => readBroadcast(socket, matches()[0].id),
    edit: (fields: Partial<CreateMatch>) =>
      api.editMatch(socket, { id: matches()[0].id, ...fields }),
  }
}

test('a planned match broadcast stops at the first finish and clears on reset', async () => {
  const game = await race()
  const id = await game.plan()
  expect((await game.read()).running).toBe(false)
  await game.start()
  await game.throttle(1, 1, 300)
  await game.cross(2, 0, 850, 'checkpoint')
  expect(await game.read()).toMatchObject({
    running: true,
    seats: [{ splits: { 2: 850 } }, { chug: 300 }],
  })
  await game.cross(3, 1, 1000)
  const { match, ...timing } = await game.read()
  expect(match).toEqual(game.match())
  expect(match).toMatchObject({ id, webhookCapture: game.gameId })
  expect(timing).toEqual({
    success: true,
    elapsed: 1000,
    running: false,
    ended: false,
    pending: false,
    laps: 1,
    sectors: 3,
    seats: [
      { chug: null, finish: null, splits: { 2: 850 }, respawn: null },
      { chug: 300, finish: 1000, splits: { 3: 1000 }, respawn: null },
    ],
  })
  const viewer = await api.loginAs('broadcast-viewer')
  expect(await readBroadcast(viewer, id)).toEqual({ match, ...timing })
  await assert.rejects(readBroadcast(viewer, 'missing'), {
    message: loc.no.error.messages.not_in_db('missing'),
  })
  await assert.rejects(readBroadcast(api.createTestSocket('anonymous'), id))

  await game.throttle(4, 0, 1100)
  await game.cross(5, 0, 1200)
  const { match: settled, ...after } = await game.read()
  expect(settled).toMatchObject({ status: 'completed', winner: game.rival })
  expect(after).toEqual(timing)
  await game.edit({ status: 'planned', winner: null })
  const empty = { chug: null, finish: null, splits: {}, respawn: null }
  expect(await game.read()).toMatchObject({
    running: false,
    seats: [empty, empty],
  })
})

test('an aborted race stops the broadcast even with an event missing', async () => {
  const game = await race()
  await game.start()
  await game.throttle(1, 0, 40)
  await game.cross(2, 0, 500, 'checkpoint')
  expect((await game.read()).running).toBe(true)
  await game.throttle(4, 1, 600)
  await game.end(5, 'aborted')
  expect(game.match().status).toBe('in_progress')
  expect(await game.read()).toMatchObject({
    running: false,
    ended: true,
    pending: false,
    elapsed: 20000,
    seats: [{ chug: 40, splits: { 2: 500 } }, { chug: 600 }],
  })
})

test('a completed end stays pending until the finish arrives or an admin settles the match', async () => {
  for (const settle of ['finish', 'completed', 'cancelled']) {
    const game = await race()
    await game.start()
    await game.throttle(1, 0, 40)
    await game.cross(2, 1, 700, 'checkpoint', [1, 1, 1])
    await game.cross(4, 1, 1200, 'checkpoint')
    await game.end(5)
    expect(await game.read(), settle).toMatchObject({
      running: false,
      ended: true,
      pending: true,
      elapsed: 700,
      seats: [{ finish: null, splits: {} }, { splits: { 1: 700 } }],
    })
    if (settle === 'finish') {
      await game.cross(3, 0, 1000)
      expect(await game.read()).toMatchObject({
        running: false,
        ended: true,
        pending: false,
        elapsed: 1000,
        seats: [{ finish: 1000 }, { finish: null }],
      })
      continue
    }
    const seats = { user1: game.user, user2: game.rival }
    if (settle === 'completed')
      await game.edit({ ...seats, status: 'completed', winner: game.rival })
    else await game.edit({ ...seats, status: 'cancelled' })
    const settled = await game.read()
    expect(settled, settle).toMatchObject({ pending: false, ended: true })
    expect(settled.seats.map(s => s.splits)).toEqual([{}, { 1: 700, 2: 1200 }])
  }
})

test("each player's first timed finish decides the broadcast and the result", async () => {
  const game = await race()
  await game.start()
  await game.cross(1, 0, 0)
  await game.cross(2, 1, 600, 'checkpoint', [1, 1, 1])
  expect(game.match().status).toBe('in_progress')
  expect(await game.read()).toMatchObject({
    running: true,
    seats: [{ finish: null }, { splits: { 1: 600 } }],
  })
  await game.cross(3, 1, 1400)
  expect(game.match().status).toBe('draft')
  await game.cross(4, 0, 1300)
  await game.cross(5, 1, 900)
  expect(await game.read()).toMatchObject({
    running: false,
    elapsed: 1300,
    seats: [{ finish: 1300 }, { finish: null }],
  })
  expect(game.match()).toMatchObject({
    user1DurationMs: 1300,
    user2DurationMs: 1400,
  })

  const tie = await race()
  await tie.start()
  await tie.cross(1, 1, 1000)
  await tie.cross(2, 0, 1000)
  expect(await tie.read()).toMatchObject({
    elapsed: 1000,
    seats: [{ finish: 1000 }, { finish: 1000 }],
  })
})

test('a finish after cancellation leaves the broadcast unfinished', async () => {
  const game = await race()
  await game.start()
  await game.throttle(1, 0, 40)
  await game.cross(2, 0, 700, 'checkpoint')
  await game.edit({ status: 'cancelled' })
  await game.cross(3, 0, 1300)
  await game.cross(4, 1, 1400, 'checkpoint')
  expect(await game.read()).toMatchObject({
    match: { status: 'cancelled' },
    running: false,
    seats: [
      { chug: 40, finish: null, splits: { 2: 700 } },
      { finish: null, splits: { 2: 1400 } },
    ],
  })
})

test('a broadcast layout comes from the start, then the capture, then the saved track', async () => {
  const openLaps = { isLaps: true, totalLaps: undefined, checkpointsPerLap: 1 }
  const cases: {
    label: string
    saved?: Partial<CreateTrack>
    map?: Partial<StartEvent['map']>
    crossings?: [type: SeatEvent, durationMs: number, point: Point][]
    layout: { laps?: number; sectors?: number }
  }[] = [
    {
      label: 'observed laps extend the saved count',
      saved: { totalLaps: 1 },
      map: openLaps,
      crossings: [['lap', 1000, [2, 0, 2]]],
      layout: { laps: 2, sectors: 2 },
    },
    {
      label: 'the first timed finish overrides the saved laps',
      saved: { totalLaps: 3 },
      map: openLaps,
      crossings: [
        ['finish', 0, [1, 2, 2]],
        ['finish', 2000, [2, 2, 4]],
      ],
      layout: { laps: 2, sectors: 2 },
    },
    {
      label: 'a point-to-point start ignores the saved laps',
      saved: { totalLaps: 3 },
      map: { isLaps: false, totalLaps: undefined },
      layout: { laps: 1, sectors: 3 },
    },
    {
      label: 'without a start, a later-lap checkpoint beats the saved sectors',
      saved: { checkpointsPerLap: 2 },
      crossings: [['checkpoint', 1000, [2, 1, 5]]],
      layout: { sectors: 4 },
    },
    {
      label: 'without a start, a higher lap-one checkpoint is never hidden',
      saved: { checkpointsPerLap: 2 },
      crossings: [['checkpoint', 1000, [1, 4, 4]]],
      layout: { sectors: 5 },
    },
  ]
  for (const { label, saved, map, crossings = [], layout } of cases) {
    const game = await race(saved)
    if (map) await game.start(map)
    await game.throttle(1, 0, 40)
    for (const [i, [type, durationMs, point]] of crossings.entries())
      await game.cross(i + 2, 0, durationMs, type, point)
    if (!map) await game.edit({ track: game.track })
    const data = await game.read()
    expect(data, label).toMatchObject(layout)
    const last = crossings.at(-1)
    if (last)
      expect(data.seats[0].splits, label).toEqual({ [last[2][2]]: last[1] })
  }

  const planned = await race({ totalLaps: 3, checkpointsPerLap: 4 })
  await planned.plan()
  await api.deleteTrack(planned.socket, planned.track)
  expect(await planned.read(), 'deleted track').toMatchObject({
    laps: 3,
    sectors: 5,
  })
})

test('a lap race broadcast keeps time and waits for missing events', async () => {
  const game = await race()
  await game.plan()
  const began = Date.now()
  await game.start({ isLaps: true, totalLaps: 2, checkpointsPerLap: 1 })
  setSystemTime(began + 500)
  await game.cross(2, 0, 500, 'checkpoint', [1, 1, 1])
  setSystemTime(began + 10000)
  await game.throttle(1, 0, 40)
  expect(await game.read()).toMatchObject({
    running: true,
    elapsed: 10000,
    seats: [{ chug: 40, splits: { 1: 500 } }, {}],
  })
  await game.cross(3, 0, 1000, 'lap', [2, 0, 2])
  await game.cross(4, 0, 1500, 'checkpoint', [2, 1, 3])
  await game.cross(6, 1, 2100, 'finish', [2, 2, 4])
  const idle = { chug: null, finish: null, splits: {}, respawn: null }
  const waiting = await game.read()
  expect(waiting.running).toBe(true)
  expect(waiting.seats[1]).toEqual(idle)
  await game.edit({ status: 'draft' })
  const draft = await game.read()
  expect(draft.running).toBe(false)
  expect(draft.seats[1]).toMatchObject({ finish: 2100, splits: { 4: 2100 } })
  await game.edit({ status: 'in_progress' })
  await game.cross(5, 0, 2000, 'finish', [2, 2, 4])
  const splits = { 1: 500, 2: 1000, 3: 1500, 4: 2000 }
  expect(await game.read()).toMatchObject({
    laps: 2,
    sectors: 2,
    running: false,
    seats: [{ chug: 40, finish: 2000, splits, respawn: null }, idle],
  })
  await game.cross(7, 1, 1800, 'respawn', [1, 0, 0])
  expect((await game.read()).seats[1].respawn).toBe(1800)
  await game.end(8)
  expect(await game.read()).toMatchObject({ elapsed: 2000, ended: true })
})
