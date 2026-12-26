import { getSessionQueue } from '@common/utils/activeEntry'
import { formatApproximateTime, formatEstimatedStart } from '@common/utils/date'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import { broadcastTournaments } from './setup'
import * as api from './utils'

const minute = 60_000
const race = 70_000
const usual = 108_000

async function prepare(prefix: string, count: number, date: Date) {
  const socket = await api.adminSocket()
  const players = await api.createUsers(
    Array.from({ length: count }, (_, i) => `${prefix}${i}`)
  )
  const session = await api.createSession(socket, players, date)
  const [{ id: groupTrack }] = await api.createTracks()
  const draft = await api.draftCup(socket, session, { groupTrack })
  const track = draft.config.tieBreakerTrack
  assert(track)
  await api.importRows('timeEntries', [
    ...[50000, 60000, 80000, 300000].map((duration, i) => ({
      user: players[i].id,
      track: groupTrack,
      duration,
    })),
    { user: players[0].id, track, duration: 170000 },
  ])
  const get = () => api.getCup(socket, session)
  async function times() {
    const { matches, schedule } = await get()
    assert(schedule)
    return {
      ...schedule,
      starts: matches.map(m => schedule.startsAt[m.id] ?? 0),
    }
  }
  return { socket, session, get, times }
}

test('draft estimates use median laps and longer gaps after match 35', async () => {
  const date = new Date(Date.UTC(2035, 0, 16, 19, 1))
  setSystemTime(date.getTime() - minute)
  const { socket, session, get, times } = await prepare('estimate', 12, date)
  const { starts, lateAfter, endsAt, pace } = await times()
  expect(starts).toHaveLength(67)
  expect(starts[0]).toBe(date.getTime())
  expect(lateAfter).toBe(starts[0])
  expect(endsAt).toBe(starts[66] + 170000)
  expect(pace).toBeNull()
  expect(
    [0, 1, 66].map(i => formatEstimatedStart(starts[i], Date.now()))
  ).toEqual(['om 1 min', 'om 4 min', '23:52'])
  expect(formatApproximateTime(endsAt)).toBe('~23:55')
  const gapBefore = (n: number) => starts[n - 1] - starts[n - 2] - race
  expect([2, 35, 45, 55, 67].map(gapBefore)).toEqual([
    usual,
    usual,
    156000,
    204000,
    204000,
  ])
  for (const fields of [
    { date: new Date(0) },
    { date: null, status: 'tentative' },
    { date, status: 'cancelled' },
  ] satisfies Partial<Parameters<typeof api.editSession>[1]>[]) {
    await api.editSession(socket, { id: session, ...fields })
    expect((await get()).schedule).toBeNull()
  }
}, 30000)

test('pace excludes long breaks and affects the next 15 starts, including pinned matches', async () => {
  let at = Date.UTC(2036, 0, 16, 12)
  setSystemTime(at)
  const { socket, session, get, times } = await prepare('pace', 8, new Date(at))
  const { matches } = await api.startCup(socket, await get())
  for (const [i, gap] of [0, 2, 2, 25, 2, 2, 2].entries()) {
    at += gap * minute + race
    setSystemTime(at)
    const { id, user1 } = matches[i]
    await api.editMatch(socket, { id, winner: user1, status: 'completed' })
    if (i === 5) expect((await times()).pace).toBeNull()
  }
  const { starts, pace } = await times()
  expect(pace).toEqual({ gap: 2 * minute, usual })
  const gap = (usual + 2 * minute) / 2
  expect(starts.slice(0, 7)).toEqual(Array<number>(7).fill(0))
  expect(starts[7]).toBe(at + gap)
  expect(starts[8]).toBe(at + 2 * gap + race)
  expect(starts[21] - starts[20] - race).toBe(gap)
  expect(starts[22] - starts[21] - race).toBe(usual)
  broadcastTournaments.mockClear()
  await api.pinEntry(socket, session, { kind: 'match', id: matches[9].id })
  expect(broadcastTournaments).toHaveBeenCalledTimes(1)
  const pinned = await times()
  expect([pinned.starts[9], pinned.starts[7]]).toEqual(starts.slice(7, 9))
}, 30000)

test('forecasts include undecided knockout seats in actual play order', async () => {
  const { socket, session, edit } = await api.cup('forecast', 8, {
    groupsCount: 4,
    advancementCount: 2,
    eliminationType: 'double',
  })
  await api.editSession(socket, { id: session, date: new Date() })
  const played: string[] = []
  const forecasts: string[][] = []
  for (let i = 0; i < 18; i++) {
    const details = await api.getCup(socket, session)
    assert(details.schedule)
    forecasts.push(Object.keys(details.schedule.startsAt))
    const { now } = getSessionQueue(session, details.matches, [], details)
    assert(now?.kind === 'match')
    const { id, user1, user2 } = now.entry
    assert(user1 && user2)
    await edit(id, { winner: [user1, user2].sort()[0], status: 'completed' })
    played.push(id)
  }
  expect((await api.getCup(socket, session)).schedule).toBeNull()
  expect(forecasts).toEqual(played.map((_, i) => played.slice(i)))
}, 30000)
