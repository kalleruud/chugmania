import loc from '@common/locale/locales'
import type { EditMatchRequest } from '@common/models/match'
import type { CreateTrack } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getSessionQueue } from '@common/utils/activeEntry'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import BroadcastManager from '../backend/src/managers/broadcast.manager'
import WebhookManager from '../backend/src/managers/webhook.manager'
import { isWebhookEvent } from '../backend/src/models/webhook'
import type { Event, StartEvent } from '../backend/src/models/webhook.generated'
import { json, serve } from './downloads'
import nextFixture from './fixtures/webhook-next.json'
import turboFixture from './fixtures/webhook-turbo.json'
import { setupHttp, webhook } from './http'
import { broadcast, broadcastTournaments, latest } from './setup'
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
      user2DurationMs: null,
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
  const [{ id }] = draft.matches
  await assert.rejects(BroadcastManager.onGetMatchBroadcast(socket, { id }))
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
  const aborted = capture(send)
  await aborted.post({ ...next.start, map: { ...next.start.map, uid } })
  await aborted.post({ ...next.checkpoint, sequence: 1 })
  await aborted.post({ ...next.end, sequence: 3 })
  const winner = planned.user1
  await api.editMatch(socket, { id: match.id, status: 'cancelled', winner })
  await aborted.post({ ...next.finish, sequence: 2 })
  const [cup] = broadcastTournaments.mock.lastCall?.[0] ?? []
  const late = cup.matches.find(m => m.id === match.id)
  expect(late).toMatchObject({ winner, duration: 41000, user2DurationMs: null })
  await reset(match.id)
  await duel(send, uid, 42000)
  const decided = final()
  expect(decided).toMatchObject({ status: 'completed', winner: planned.user1 })
  await api.swapSeats(socket, planned.id)
  expect(group()).toMatchObject({ user1: planned.user1, winner: planned.user1 })
  expect(final()).toEqual(decided)
}, 30000)

type SeatEvent = 'checkpoint' | 'lap' | 'respawn' | 'finish'
type Point = [lap: number, index: number, overall: number]

async function race(saved: Partial<CreateTrack> = {}) {
  const { socket, session, user, send, matches } = await startSessionToday()
  const uid = Bun.randomUUIDv7()
  const [{ id: track }] = await api.createTracks(1, { uid, ...saved })
  const user2 = (await api.createUser(`rival-${uid}`)).id
  const { post } = capture(send)
  const { start, throttle, finish, end } = next
  const match = () => matches()[0]
  return {
    seats: { track, user1: user, user2 },
    socket,
    session,
    match,
    start: (map: Partial<StartEvent['map']> = {}) =>
      post({
        ...start,
        map: { ...start.map, checkpointsPerLap: 2, uid, ...map },
      }),
    throttle: (sequence: number, seat: number, durationMs: number) =>
      post({ ...throttle, sequence, player: start.players[seat], durationMs }),
    cross: (
      sequence: number,
      seat: number,
      durationMs: number,
      type: SeatEvent = 'finish',
      [lapNumber, checkpointLapIndex, checkpointIndex]: Point = [1, 2, 2]
    ) =>
      post({
        ...finish,
        type,
        sequence,
        durationMs,
        player: start.players[seat],
        checkpoint: { lapNumber, checkpointLapIndex, checkpointIndex },
      }),
    end: (sequence: number) => post({ ...end, sequence, durationMs: 20000 }),
    read: async (actor = socket) => {
      const { id } = match()
      const data = await BroadcastManager.onGetMatchBroadcast(actor, { id })
      api.assertResponse(data)
      return data
    },
    edit: (fields: Partial<EditMatchRequest>) =>
      api.editMatch(socket, { id: match().id, ...fields }),
  }
}

test('viewers follow a planned match until the first finish, whatever arrives late', async () => {
  const game = await race()
  const { id } = await api.createMatch(game.socket, game.session, game.seats)
  await api.pinEntry(game.socket, game.session, { kind: 'match', id })
  await game.start({ isLaps: true, totalLaps: 2, checkpointsPerLap: 1 })
  await game.throttle(1, 0, 40)
  setSystemTime(Date.now() + 10000)
  await game.cross(2, 0, 500, 'checkpoint', [1, 1, 1])
  await game.cross(3, 1, 600, 'respawn', [1, 0, 0])
  await game.cross(5, 1, 2100, 'finish', [2, 2, 4])
  const viewer = await api.loginAs('broadcast-viewer')
  const chasing = { chug: null, finish: null, splits: {}, respawn: 600 }
  expect(await game.read(viewer)).toEqual({
    success: true,
    match: game.match(),
    capture: game.match().webhookCapture,
    elapsed: 10040,
    running: true,
    ended: false,
    pending: false,
    laps: 2,
    sectors: 2,
    seats: [
      { chug: 40, finish: null, splits: { 1: 500 }, respawn: null },
      chasing,
    ],
  })
  await assert.rejects(game.read(api.createTestSocket('anonymous')))

  await game.edit({ user1DurationMs: 500 })
  await game.cross(4, 0, 2000, 'finish', [2, 2, 4])
  await game.end(6)
  const { match, ...timing } = await game.read()
  expect(match).toMatchObject({ winner: match.user1, duration: 2000 })
  expect(timing).toMatchObject({
    elapsed: 2000,
    running: false,
    ended: true,
    seats: [{ finish: 2000, splits: { 1: 500, 4: 2000 } }, chasing],
  })
  await game.edit({ winner: match.user2 })
  await game.edit({ user2DurationMs: 2200 })
  expect(game.match().duration).toBe(2200)
  await game.edit({ status: 'planned', winner: null })
  expect((await game.read()).seats[0]).toMatchObject({ chug: null, splits: {} })
})

test('a lost event keeps a broadcast pending, and a late finish counts on open and closed matches', async () => {
  for (const closed of ['', 'completed', 'cancelled']) {
    const cancelled = closed === 'cancelled'
    const game = await race()
    await game.start()
    await game.throttle(1, 0, 40)
    await game.cross(2, 0, 0)
    await game.cross(3, 1, 700, 'checkpoint', [1, 1, 1])
    expect(game.match().status).toBe('in_progress')
    await game.cross(5, 1, 1200, 'checkpoint')
    await game.end(7)
    expect(await game.read(), `closed: ${closed}`).toMatchObject({
      match: { status: 'draft', user1DurationMs: null },
      running: false,
      pending: true,
      elapsed: 700,
      seats: [{ finish: null }, { splits: { 1: 700 } }],
    })
    // Both are first completed too early, as an admin might do while it waits.
    if (closed) {
      await game.edit({ ...game.match(), ...game.seats, status: 'completed' })
      expect(game.match().winner).toBeNull()
      if (cancelled) await game.edit({ status: 'cancelled' })
    }
    await game.cross(6, 0, 1350)
    await game.cross(4, 0, 1300)
    const splits = { 1: 700, 2: 1200 }
    expect(await game.read(), `closed: ${closed}`).toMatchObject({
      match: { user1DurationMs: 1300 },
      pending: false,
      elapsed: cancelled ? 20000 : 1300,
      seats: [{ finish: cancelled ? null : 1300 }, { finish: null, splits }],
    })
    if (cancelled) await game.edit({ status: 'draft' })
    const winner = game.seats.user1
    await game.edit(
      closed === 'completed' ? { winner } : { status: 'completed' }
    )
    await game.edit(game.seats)
    expect(game.match()).toMatchObject({ winner, duration: 1300 })
    await game.edit({ user1DurationMs: null })
    await game.edit({ user2DurationMs: 1400 })
    expect(game.match()).toMatchObject({ winner, duration: null })
  }
})

test('a broadcast layout comes from the start, then the capture, then the saved track', async () => {
  type Case = [Partial<CreateTrack>, number[], [SeatEvent, Point]?, object?]
  const open = { isLaps: true, totalLaps: undefined, checkpointsPerLap: 1 }
  const sprint = { isLaps: false, totalLaps: undefined }
  const cases: Case[] = [
    [{ totalLaps: 1 }, [2, 2], ['lap', [2, 0, 2]], open],
    [{ totalLaps: 3 }, [2, 2], ['finish', [2, 2, 4]], open],
    [{ totalLaps: 3 }, [1, 3], ['checkpoint', [1, 1, 1]], sprint],
    [{ checkpointsPerLap: 2 }, [2, 4], ['checkpoint', [2, 1, 5]]],
    [{ checkpointsPerLap: 2 }, [1, 5], ['checkpoint', [1, 4, 4]]],
    [{ totalLaps: 3, checkpointsPerLap: 4 }, [3, 5]],
  ]
  for (const [i, [saved, layout, crossing, map]] of cases.entries()) {
    const { socket, session, seats, ...game } = await race(saved)
    if (map) await game.start(map)
    if (crossing) await game.cross(1, 0, 1000, ...crossing)
    else await api.createMatch(socket, session, seats)
    await game.edit({ track: seats.track })
    await api.deleteTrack(socket, seats.track)
    const { laps, sectors } = await game.read()
    expect([laps, sectors], `case ${i}`).toEqual(layout)
  }
})
