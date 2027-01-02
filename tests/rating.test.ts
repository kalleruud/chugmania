import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { latest } from './setup'
import * as api from './utils'

const rating = (id: string) => {
  const row = latest('all_rankings').find(row => row.user === id)
  assert(row)
  return row
}

test('overall rank movement spans three result sessions including track-only sessions', async () => {
  const [a, b, newcomer] = (
    await api.createUsers(['movement-a', 'movement-b', 'movement-new'])
  ).map(u => u.id)
  const [track] = await api.createTracks()
  const socket = await api.adminSocket()
  const day = (n: number) =>
    api.createSession(socket, [], new Date(Date.UTC(2300, 0, n)))
  const game = (session: string, winner: string) => ({
    session,
    user1: a,
    user2: b,
    winner,
    status: 'completed',
  })
  await api.importRows('matches', [game(await day(1), a)])
  const previous = new Map(
    latest('all_rankings').map(row => [row.user, row.ranking])
  )
  const session = await day(2)
  const practice = await day(3)
  await day(4)
  await api.importRows('matches', [
    ...Array.from({ length: 4 }, () => game(session, b)),
    game(await day(5), b),
  ])
  await day(6)
  await api.importRows(
    'timeEntries',
    [newcomer, b].map((user, i) => ({
      session: practice,
      user,
      track: track.id,
      duration: 100 + i * 100,
    }))
  )
  for (const user of [a, b]) {
    const current = rating(user)
    const before = previous.get(user)
    assert(before)
    expect(current.recentChange).toBe(before - current.ranking)
  }
  assert(rating(b).sessionChanges[session] > 0)
  assert(rating(a).sessionChanges[session] < 0)
  assert.equal(rating(a).sessionChanges[practice], undefined)
  assert(rating(newcomer).sessionChanges[practice] > 0)
  expect(rating(b).recentChange).toBeGreaterThan(0)
  expect(rating(a).recentChange).toBeLessThan(0)
  expect(rating(newcomer).recentChange).toBeNull()
}, 15000)

test('ratings count every raced track, skip drafts and deleted results, and keep the order of ties', async () => {
  const [fastest, middle, slowest, older, tied, tiedLast, unrated, ...losers] =
    (
      await api.createUsers(Array.from({ length: 10 }, (_, i) => `rated-${i}`))
    ).map(u => u.id)
  const [first, second] = await api.createTracks(2)
  const date = (hour = 0) => new Date(Date.UTC(2299, 0, 1, hour))
  const session = await api.createSession(await api.adminSocket(), [], date())
  const time = (user: string, track: string, duration: number, at: number) => ({
    session,
    user,
    track,
    duration,
    createdAt: date(at),
  })
  await api.importRows('timeEntries', [
    time(fastest, first.id, 100, 1),
    time(middle, first.id, 200, 2),
    time(middle, second.id, 100, 3),
    time(slowest, second.id, 200, 4),
  ])
  const mid = rating(middle).trackRating
  expect(rating(fastest).trackRating).toBeGreaterThan(mid)
  expect(mid).toBeGreaterThan(rating(slowest).trackRating)

  const row = { session, status: 'completed', deletedAt: null }
  const skipped = [{ status: 'draft' }, { deletedAt: date() }]
  const match = (winner: string, i: number, hour: number) => ({
    ...row,
    user1: winner,
    user2: losers[i],
    winner,
    createdAt: date(hour),
  })
  await api.importRows('matches', [
    match(older, 0, 1),
    match(tied, 1, 2),
    match(tiedLast, 2, 2),
    ...skipped.map(fields => ({ ...match(unrated, 0, 3), ...fields })),
  ])
  const lap = { ...row, ...time(unrated, first.id, 100, 5) }
  await api.importRows(
    'timeEntries',
    skipped.map(fields => ({ ...lap, ...fields }))
  )
  expect(latest('all_rankings').map(r => r.user)).not.toContain(unrated)
  const { ranking } = rating(tied)
  expect(rating(tiedLast).ranking).toBe(ranking + 1)
  expect(rating(older).ranking).toBe(ranking + 2)
}, 15000)
