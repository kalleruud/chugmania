import { describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import assert from 'node:assert/strict'
import {
  matches,
  sessionDateVotes,
  sessionSignups,
  timeEntries,
  users,
} from '../backend/database/schema'
import MatchManager from '../backend/src/managers/match.manager'
import TimeEntryManager from '../backend/src/managers/timeEntry.manager'
import UserManager from '../backend/src/managers/user.manager'
import { db } from './setup'
import {
  assertResponse,
  createSession,
  createTracks,
  createUser,
  login,
} from './utils'

function getUser(id: string) {
  const user = db.select().from(users).where(eq(users.id, id)).get()
  assert(user, `Missing user ${id}`)
  return user
}

describe('Merge users', () => {
  test.serial(
    'moves references to the kept user and fills its empty fields',
    async () => {
      const moderator = await login(createUser('merge-moderator', 'moderator'))
      const source = createUser('merge-source', 'user', 'merge-source')
      const target = createUser('merge-target', 'user', 'merge-target')
      const other = createUser('merge-other', 'user', 'merge-other')
      db.update(users)
        .set({ lastName: 'Duplikat', shortName: 'MDUP' })
        .where(eq(users.id, target.id))
        .run()
      const [track] = createTracks()
      const shared = await createSession(moderator, [
        { user: source.id, response: 'yes' },
        { user: target.id, response: 'no' },
      ])
      const targetOnly = await createSession(moderator, [
        { user: target.id, response: 'maybe' },
      ])
      db.insert(sessionDateVotes)
        .values([
          { session: shared.id, user: source.id, dates: [1] },
          { session: shared.id, user: target.id, dates: [2] },
          { session: targetOnly.id, user: target.id, dates: [3] },
        ])
        .run()
      await TimeEntryManager.onPostTimeEntry(moderator, {
        type: 'CreateTimeEntryRequest',
        id: 'merge-lap',
        user: target.id,
        track: track.id,
        session: targetOnly.id,
        duration: 60000,
      }).then(assertResponse)
      await MatchManager.onCreateMatch(moderator, {
        type: 'CreateMatchRequest',
        user1: other.id,
        user2: target.id,
        track: track.id,
        status: 'completed',
        winner: target.id,
      }).then(assertResponse)

      assertResponse(
        await UserManager.onMergeUsers(moderator, {
          type: 'MergeUsersRequest',
          source: source.id,
          target: target.id,
        })
      )

      const kept = getUser(source.id)
      expect(kept).toMatchObject({
        firstName: 'merge-source',
        email: source.email,
        lastName: 'Duplikat',
        shortName: 'MDUP',
        deletedAt: null,
      })
      expect(getUser(target.id).deletedAt).toBeInstanceOf(Date)
      const allUsers = await UserManager.getAllUsers()
      expect(allUsers.map(user => user.id)).not.toContain(target.id)

      const signups = db
        .select()
        .from(sessionSignups)
        .where(eq(sessionSignups.user, source.id))
        .all()
      expect(
        signups
          .filter(signup => signup.deletedAt === null)
          .map(signup => [signup.session, signup.response])
          .toSorted()
      ).toEqual(
        [
          [shared.id, 'yes'],
          [targetOnly.id, 'maybe'],
        ].toSorted()
      )
      expect(
        db
          .select({
            session: sessionDateVotes.session,
            dates: sessionDateVotes.dates,
          })
          .from(sessionDateVotes)
          .where(eq(sessionDateVotes.user, source.id))
          .all()
          .toSorted((a, b) => a.dates[0] - b.dates[0])
      ).toEqual([
        { session: shared.id, dates: [1] },
        { session: targetOnly.id, dates: [3] },
      ])
      expect(
        db
          .select()
          .from(timeEntries)
          .where(eq(timeEntries.id, 'merge-lap'))
          .get()?.user
      ).toBe(source.id)
      expect(
        db.select().from(matches).where(eq(matches.user1, other.id)).get()
      ).toMatchObject({ user2: source.id, winner: source.id })
    }
  )

  test('rejects players without permission and admin merges by moderators', async () => {
    const player = createUser('merge-player')
    const moderator = createUser('merge-mod-2', 'moderator')
    const admin = createUser('merge-admin', 'admin')
    const duplicate = createUser('merge-duplicate')

    await assert.rejects(
      UserManager.onMergeUsers(await login(player), {
        type: 'MergeUsersRequest',
        source: player.id,
        target: duplicate.id,
      })
    )
    await assert.rejects(
      UserManager.onMergeUsers(await login(moderator), {
        type: 'MergeUsersRequest',
        source: duplicate.id,
        target: admin.id,
      })
    )
    await assert.rejects(
      UserManager.onMergeUsers(await login(admin), {
        type: 'MergeUsersRequest',
        source: duplicate.id,
        target: duplicate.id,
      })
    )
    expect(getUser(duplicate.id).deletedAt).toBeNull()
    expect(getUser(admin.id).deletedAt).toBeNull()
  })

  test('rejects users who raced each other in a match', async () => {
    const admin = await login(createUser('merge-rival-admin', 'admin'))
    const first = createUser('merge-rival-1')
    const second = createUser('merge-rival-2')
    const [track] = createTracks()
    await MatchManager.onCreateMatch(admin, {
      type: 'CreateMatchRequest',
      user1: first.id,
      user2: second.id,
      track: track.id,
    }).then(assertResponse)

    await assert.rejects(
      UserManager.onMergeUsers(admin, {
        type: 'MergeUsersRequest',
        source: first.id,
        target: second.id,
      }),
      /match mot hverandre/
    )
    expect(getUser(second.id).deletedAt).toBeNull()
  })
})
