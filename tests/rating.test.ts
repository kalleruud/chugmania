import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import { matches, sessions, timeEntries } from '../backend/database/schema'
import RatingManager from '../backend/src/managers/rating.manager'
import { db } from './setup'
import { createTracks, createUser } from './utils'

test('overall rank movement spans three result sessions including track-only sessions', () => {
  const a = createUser('movement-a').id
  const b = createUser('movement-b').id
  const newcomer = createUser('movement-new').id
  const [track] = createTracks()
  const session = (day: number) =>
    db
      .insert(sessions)
      .values({
        name: 'Ranking movement',
        date: new Date(Date.UTC(2300, 0, day)),
      })
      .returning()
      .get().id
  const game = (session: string, winner: string) =>
    db
      .insert(matches)
      .values({ session, user1: a, user2: b, winner, status: 'completed' })
      .run()
  const time = (session: string, user: string, duration: number) =>
    db
      .insert(timeEntries)
      .values({ session, user, track: track.id, duration, status: 'completed' })
      .run()
  game(session(1), a)
  RatingManager.recalculate()
  const previous = new Map(
    RatingManager.onGetRatings().map(row => [row.user, row.ranking])
  )
  const latest = session(2)
  for (let n = 0; n < 4; n++) game(latest, b)
  const practice = session(3)
  time(practice, newcomer, 100)
  time(practice, b, 200)
  session(4)
  game(session(5), b)
  session(6)
  RatingManager.recalculate()
  for (const user of [a, b]) {
    const current = RatingManager.getUserRatings(user)
    const before = previous.get(user)
    assert(current && before)
    expect(current.recentChange).toBe(before - current.ranking)
  }
  expect(RatingManager.getUserRatings(b)?.recentChange).toBeGreaterThan(0)
  expect(RatingManager.getUserRatings(a)?.recentChange).toBeLessThan(0)
  expect(RatingManager.getUserRatings(newcomer)?.recentChange).toBeNull()
})
