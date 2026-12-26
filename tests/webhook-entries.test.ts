import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { getSessionQueue } from '@common/utils/activeEntry'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import WebhookManager from '../backend/src/managers/webhook.manager'
import { isWebhookEvent } from '../backend/src/models/webhook'
import type { Event } from '../backend/src/models/webhook.generated'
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
  await post({ ...turbo.end, sequence: 2 })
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
