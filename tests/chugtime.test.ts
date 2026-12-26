import { expect, test } from 'bun:test'
import { latest } from './setup'
import * as api from './utils'

test('leaderboards use personal bests and average the last three timed sessions', async () => {
  const socket = await api.adminSocket()
  const user = (await api.createUser('chug-driver')).id
  const rival = (await api.createUser('chug-rival')).id
  const [{ id: track }] = await api.createTracks()
  const days = []
  for (const day of [1, 2, 3, 4])
    days.push(
      await api.createSession(socket, [], new Date(Date.UTC(2026, 0, day)))
    )
  const lap = (
    chugDurationMs: number,
    session?: string,
    status = 'completed'
  ) => ({ user, track, duration: 60000, chugDurationMs, session, status })
  await api.importRows('timeEntries', [
    lap(2000, days[0]),
    lap(4000, days[1]),
    lap(6000, days[1]),
    lap(5000, days[2]),
    lap(1000),
    lap(100, undefined, 'draft'),
  ])
  await api.createMatch(socket, days[3], {
    track,
    user1: user,
    user2: rival,
    winner: rival,
    user2DurationMs: 65000,
    status: 'completed',
    user1ChugDurationMs: 3000,
    user2ChugDurationMs: 2000,
  })
  const times = latest('all_chug_times')
  expect(times.best).toEqual([
    { user, durationMs: 1000 },
    { user: rival, durationMs: 2000 },
  ])
  expect(times.average).toEqual([
    { user: rival, durationMs: 2000 },
    { user, durationMs: 4500 },
  ])
}, 30000)
