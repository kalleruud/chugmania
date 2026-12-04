import AdminManager from '@backend/src/managers/admin.manager'
import {
  isRecycleRecordRequest,
  isRecycleRequest,
  RECYCLE_MAX_PAGE_SIZE,
  recycleTables,
  type RecycleItem,
} from '@common/models/recycleBin'
import { describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import assert from 'node:assert/strict'
import * as schema from '../backend/database/schema'
import {
  sessions,
  sessionSignups,
  trackMetadata,
  trackRoutePoints,
  tracks,
  users,
} from '../backend/database/schema'
import MinimapSource from '../backend/database/sources/minimap.source'
import { db, notifyRecycleBin } from './setup'
import { assertResponse, createTracks, createUser, login } from './utils'

type Socket = Awaited<ReturnType<typeof login>>

async function getAllItems(admin: Socket) {
  const items: RecycleItem[] = []
  for (;;) {
    const response = await AdminManager.onGetRecycleBin(admin, {
      offset: items.length,
      limit: RECYCLE_MAX_PAGE_SIZE,
    })
    assertResponse(response)
    items.push(...response.items)
    if (items.length >= response.total) return items
  }
}

describe('Admin recycle bin', () => {
  test('lists deleted entities without password hashes and restores them', async () => {
    const admin = await login(createUser('recycle-admin', 'admin'))
    const user = createUser('recycle-deleted-user')
    const [track] = createTracks()
    const deletedAt = new Date('2026-01-02T12:00:00Z')
    db.update(users).set({ deletedAt }).where(eq(users.id, user.id)).run()
    db.update(tracks).set({ deletedAt }).where(eq(tracks.id, track.id)).run()
    const items = await getAllItems(admin)
    const item = items.find(item => item.id === user.id)
    assert(item?.table === 'users')
    expect(item.deletedAt).toEqual(deletedAt)
    expect(item.title).toBe(user.firstName)
    expect(JSON.stringify(items)).not.toContain('passwordHash')
    expect(items.find(item => item.id === track.id)?.title).toBe(
      `#${track.name}`
    )
    assertResponse(
      await AdminManager.onMutateRecycleBin(admin, {
        table: 'users',
        id: user.id,
        action: 'restore',
      })
    )
    expect(
      db.select().from(users).where(eq(users.id, user.id)).get()?.deletedAt
    ).toBeNull()
    const after = await getAllItems(admin)
    expect(after.some(item => item.id === user.id)).toBe(false)
    assertResponse(
      await AdminManager.onMutateRecycleBin(admin, {
        table: 'tracks',
        id: track.id,
        action: 'delete',
      })
    )
    expect(
      db.select().from(tracks).where(eq(tracks.id, track.id)).get()
    ).toBeUndefined()
  })

  test('removes the minimap with a permanently deleted track', async () => {
    const admin = await login(createUser('recycle-minimap-admin', 'admin'))
    const [track] = createTracks()
    MinimapSource.save(
      { track: track.id, status: 'ready', routeVersion: 1, lengthM: 10 },
      [
        { x: 0, y: 0, z: 0, distanceM: 0, kind: 'start' },
        { x: 10, y: 0, z: 0, distanceM: 10, kind: 'finish' },
      ],
      null
    )
    db.update(tracks)
      .set({ deletedAt: new Date() })
      .where(eq(tracks.id, track.id))
      .run()

    assertResponse(
      await AdminManager.onMutateRecycleBin(admin, {
        table: 'tracks',
        id: track.id,
        action: 'delete',
      })
    )

    expect(
      db
        .select()
        .from(trackMetadata)
        .where(eq(trackMetadata.track, track.id))
        .all()
    ).toEqual([])
    expect(
      db
        .select()
        .from(trackRoutePoints)
        .where(eq(trackRoutePoints.track, track.id))
        .all()
    ).toEqual([])
  })

  test('rejects non-admins, invalid requests, and operations on active or missing records', async () => {
    const socket = await login(createUser('recycle-permissions'))
    await assert.rejects(() =>
      AdminManager.onGetRecycleBin(socket, { offset: 0, limit: 10 })
    )
    await assert.rejects(() =>
      AdminManager.onMutateRecycleBin(socket, {
        table: 'users',
        id: 'missing',
        action: 'delete',
      })
    )
    const adminUser = createUser('recycle-validation', 'admin')
    const admin = await login(adminUser)
    await assert.rejects(() =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'users',
        id: adminUser.id,
        action: 'delete',
      })
    )
    await assert.rejects(() =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tracks',
        id: 'missing',
        action: 'restore',
      })
    )
    expect(
      isRecycleRequest({ table: '__proto__', id: 'x', action: 'delete' })
    ).toBe(false)
    expect(
      isRecycleRequest({ table: 'users', id: 'x', action: 'invalid' })
    ).toBe(false)
  })

  test('requires parents to be restored and dependents to be removed first', async () => {
    const admin = await login(createUser('recycle-dependencies', 'admin'))
    const user = createUser('recycle-signup')
    const session = db
      .insert(sessions)
      .values({
        name: 'Recycle session',
        date: new Date(),
        deletedAt: new Date(),
      })
      .returning()
      .get()
    const signup = db
      .insert(sessionSignups)
      .values({
        session: session.id,
        user: user.id,
        response: 'yes',
        deletedAt: new Date(),
      })
      .returning()
      .get()
    await assert.rejects(
      () =>
        AdminManager.onMutateRecycleBin(admin, {
          table: 'sessionSignups',
          id: signup.id,
          action: 'restore',
        }),
      /tilknyttede/
    )
    await assert.rejects(
      () =>
        AdminManager.onMutateRecycleBin(admin, {
          table: 'sessions',
          id: session.id,
          action: 'delete',
        }),
      /avhengige/
    )
    expect(
      db.select().from(sessions).where(eq(sessions.id, session.id)).get()
    ).toBeDefined()
    assertResponse(
      await AdminManager.onMutateRecycleBin(admin, {
        table: 'sessions',
        id: session.id,
        action: 'restore',
      })
    )
    assertResponse(
      await AdminManager.onMutateRecycleBin(admin, {
        table: 'sessionSignups',
        id: signup.id,
        action: 'restore',
      })
    )
    expect(
      db
        .select()
        .from(sessionSignups)
        .where(eq(sessionSignups.id, signup.id))
        .get()?.deletedAt
    ).toBeNull()
  })
})

test('recycle bin includes every soft-deletable table without webhook payloads', async () => {
  const admin = await login(createUser('recycle-all-tables', 'admin'))
  const deletedAt = new Date()
  const user = createUser('recycle-all-deleted')
  db.update(users).set({ deletedAt }).where(eq(users.id, user.id)).run()
  const [track] = createTracks()
  db.update(tracks).set({ deletedAt }).where(eq(tracks.id, track.id)).run()
  const session = db
    .insert(sessions)
    .values({ name: 'All deleted records', date: new Date(), deletedAt })
    .returning()
    .get()
  db.insert(sessionSignups)
    .values({ session: session.id, user: user.id, response: 'yes', deletedAt })
    .run()
  db.insert(schema.timeEntries).values({ user: user.id, deletedAt }).run()
  const match = db
    .insert(schema.matches)
    .values({ deletedAt })
    .returning()
    .get()
  const tournament = db
    .insert(schema.tournaments)
    .values({ session: session.id, deletedAt })
    .returning()
    .get()
  db.insert(schema.tournamentStages)
    .values({
      tournament: tournament.id,
      stage: 'group',
      tracks: [track.id],
      deletedAt,
    })
    .run()
  const group = db
    .insert(schema.tournamentGroups)
    .values({ tournament: tournament.id, name: 'Deleted group', deletedAt })
    .returning()
    .get()
  db.insert(schema.tournamentPlayers)
    .values({
      tournament: tournament.id,
      user: user.id,
      groupId: group.id,
      admission: 1,
      rating: 1000,
      deletedAt,
    })
    .returning()
    .get()
  const fixture = db
    .insert(schema.tournamentMatches)
    .values({
      tournament: tournament.id,
      matchId: match.id,
      groupId: group.id,
      bracket: 'group',
      round: 1,
      order: 1,
      deletedAt,
    })
    .returning()
    .get()
  db.insert(schema.tournamentMatchSlots)
    .values({
      tournamentMatch: fixture.id,
      position: 1,
      kind: 'player',
      slotHolderId: user.id,
      deletedAt,
    })
    .run()
  const capture = db
    .insert(schema.webhookCaptures)
    .values({
      gameId: 'recycle-private-game',
      session: session.id,
      totalPlayers: 1,
      sourceGame: 'turbo',
      pluginName: 'test',
      pluginVersion: 'test',
      deletedAt,
    })
    .returning()
    .get()
  db.insert(schema.webhookEvents)
    .values({
      eventId: 'recycle-private-event',
      capture: capture.id,
      sequence: 1,
      type: 'test',
      occurredAt: new Date(),
      rawPayload: 'private-webhook-sentinel',
      deletedAt,
    })
    .run()
  const items = await getAllItems(admin)
  expect([...new Set(items.map(item => item.table))].sort()).toEqual(
    [...recycleTables].sort()
  )
  expect(JSON.stringify(items)).not.toContain('private-webhook-sentinel')
  db.insert(schema.tournaments).values({ session: session.id }).run()
  db.update(sessions)
    .set({ deletedAt: null })
    .where(eq(sessions.id, session.id))
    .run()
  await assert.rejects(() =>
    AdminManager.onMutateRecycleBin(admin, {
      table: 'tournaments',
      id: tournament.id,
      action: 'restore',
    })
  )
  expect(
    db
      .select()
      .from(schema.tournaments)
      .where(eq(schema.tournaments.id, tournament.id))
      .get()?.deletedAt
  ).toEqual(deletedAt)
})

async function deletedFixture(name: string) {
  const adminUser = createUser(`${name}-admin`, 'admin')
  const admin = await login(adminUser)
  const user = createUser(`${name}-player`)
  const [track] = createTracks()
  const session = db
    .insert(sessions)
    .values({ name, date: new Date() })
    .returning()
    .get()
  const tournament = db
    .insert(schema.tournaments)
    .values({ session: session.id, tieBreakerTrack: track.id })
    .returning()
    .get()
  const group = db
    .insert(schema.tournamentGroups)
    .values({ tournament: tournament.id, name })
    .returning()
    .get()
  for (const [index, player] of [adminUser, user].entries()) {
    db.insert(schema.tournamentPlayers)
      .values({
        id: `${tournament.id}:${player.id}`,
        tournament: tournament.id,
        user: player.id,
        groupId: group.id,
        admission: index + 1,
        rating: 1000,
      })
      .run()
  }
  const stage = db
    .insert(schema.tournamentStages)
    .values({ tournament: tournament.id, stage: 'group', tracks: [track.id] })
    .returning()
    .get()
  const match = db
    .insert(schema.matches)
    .values({
      session: session.id,
      track: track.id,
      user1: adminUser.id,
      user2: user.id,
      stage: 'group',
    })
    .returning()
    .get()
  const deletedAt = new Date()
  const fixture = db
    .insert(schema.tournamentMatches)
    .values({
      tournament: tournament.id,
      matchId: match.id,
      groupId: group.id,
      bracket: 'group',
      round: 1,
      order: 1,
      deletedAt,
    })
    .returning()
    .get()
  const slots = db
    .insert(schema.tournamentMatchSlots)
    .values([
      {
        tournamentMatch: fixture.id,
        position: 1,
        kind: 'player',
        slotHolderId: adminUser.id,
        deletedAt,
      },
      {
        tournamentMatch: fixture.id,
        position: 2,
        kind: 'player',
        slotHolderId: user.id,
        deletedAt,
      },
    ])
    .returning()
    .all()
  return { admin, user, track, stage, group, fixture, slots, deletedAt }
}

test('restores tournament fixtures and their required slots atomically', async () => {
  const { admin, user, fixture, slots, deletedAt } =
    await deletedFixture('recycle-fixture')
  db.update(users).set({ deletedAt }).where(eq(users.id, user.id)).run()
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tournamentMatches',
        id: fixture.id,
        action: 'restore',
      }),
    /tilknyttede/
  )
  expect(
    db
      .select()
      .from(schema.tournamentMatches)
      .where(eq(schema.tournamentMatches.id, fixture.id))
      .get()?.deletedAt
  ).toEqual(deletedAt)
  for (const slot of slots)
    expect(
      db
        .select()
        .from(schema.tournamentMatchSlots)
        .where(eq(schema.tournamentMatchSlots.id, slot.id))
        .get()?.deletedAt
    ).toEqual(deletedAt)
  assertResponse(
    await AdminManager.onMutateRecycleBin(admin, {
      table: 'users',
      id: user.id,
      action: 'restore',
    })
  )
  assertResponse(
    await AdminManager.onMutateRecycleBin(admin, {
      table: 'tournamentMatches',
      id: fixture.id,
      action: 'restore',
    })
  )
  expect(
    db
      .select()
      .from(schema.tournamentMatches)
      .where(eq(schema.tournamentMatches.id, fixture.id))
      .get()?.deletedAt
  ).toBeNull()
  for (const slot of slots)
    expect(
      db
        .select()
        .from(schema.tournamentMatchSlots)
        .where(eq(schema.tournamentMatchSlots.id, slot.id))
        .get()?.deletedAt
    ).toBeNull()
})

test('preserves logical slot and stage dependencies, including deleted records', async () => {
  const { admin, user, track, stage, group, fixture, slots, deletedAt } =
    await deletedFixture('recycle-logical')
  db.update(schema.tournamentStages)
    .set({ deletedAt })
    .where(eq(schema.tournamentStages.id, stage.id))
    .run()
  db.update(tracks).set({ deletedAt }).where(eq(tracks.id, track.id)).run()
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tournamentStages',
        id: stage.id,
        action: 'restore',
      }),
    /tilknyttede/
  )
  db.update(schema.matches)
    .set({ track: null })
    .where(eq(schema.matches.track, track.id))
    .run()
  db.update(schema.tournaments)
    .set({ tieBreakerTrack: null })
    .where(eq(schema.tournaments.tieBreakerTrack, track.id))
    .run()
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tracks',
        id: track.id,
        action: 'delete',
      }),
    /avhengige/
  )
  db.update(schema.matches)
    .set({ user2: null })
    .where(eq(schema.matches.user2, user.id))
    .run()
  db.delete(schema.tournamentPlayers)
    .where(eq(schema.tournamentPlayers.user, user.id))
    .run()
  db.update(users).set({ deletedAt }).where(eq(users.id, user.id)).run()
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'users',
        id: user.id,
        action: 'delete',
      }),
    /avhengige/
  )
  db.update(schema.tournamentMatchSlots)
    .set({ kind: 'group_rank', slotHolderId: group.id, rank: 1 })
    .where(eq(schema.tournamentMatchSlots.id, slots[1].id))
    .run()
  db.update(schema.tournamentMatchSlots)
    .set({ kind: 'match_winner', slotHolderId: fixture.id })
    .where(eq(schema.tournamentMatchSlots.id, slots[0].id))
    .run()
  db.delete(schema.tournamentPlayers)
    .where(eq(schema.tournamentPlayers.groupId, group.id))
    .run()
  db.update(schema.tournamentMatches)
    .set({ groupId: null })
    .where(eq(schema.tournamentMatches.id, fixture.id))
    .run()
  db.update(schema.tournamentGroups)
    .set({ deletedAt })
    .where(eq(schema.tournamentGroups.id, group.id))
    .run()
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tournamentGroups',
        id: group.id,
        action: 'delete',
      }),
    /avhengige/
  )
  await assert.rejects(
    () =>
      AdminManager.onMutateRecycleBin(admin, {
        table: 'tournamentMatches',
        id: fixture.id,
        action: 'restore',
      }),
    /tilknyttede/
  )
  expect(
    db
      .select()
      .from(schema.tournamentMatchSlots)
      .where(eq(schema.tournamentMatchSlots.id, slots[0].id))
      .get()?.deletedAt
  ).toEqual(deletedAt)
})

test('record details expose complete deleted records only to admins and never include password hashes', async () => {
  const adminUser = createUser('recycle-detail-admin', 'admin')
  const admin = await login(adminUser)
  const regular = await login(createUser('recycle-detail-regular'))
  const deleted = createUser('recycle-detail-deleted')
  const deletedAt = new Date()
  db.update(users).set({ deletedAt }).where(eq(users.id, deleted.id)).run()
  const response = await AdminManager.onGetRecycleRecord(admin, {
    table: 'users',
    id: deleted.id,
  })
  assertResponse(response)
  expect(response.record.email).toBe(deleted.email)
  expect(response.record.deletedAt).toEqual(deletedAt)
  expect(Object.hasOwn(response.record, 'passwordHash')).toBe(false)
  const session = db
    .insert(sessions)
    .values({
      name: 'Detail session',
      date: new Date(),
      description: 'Full record description',
      deletedAt,
    })
    .returning()
    .get()
  const details = await AdminManager.onGetRecycleRecord(admin, {
    table: 'sessions',
    id: session.id,
  })
  assertResponse(details)
  expect(details.record.description).toBe('Full record description')
  const signup = db
    .insert(sessionSignups)
    .values({
      session: session.id,
      user: deleted.id,
      response: 'maybe',
      deletedAt,
    })
    .returning()
    .get()
  const signupDetails = await AdminManager.onGetRecycleRecord(admin, {
    table: 'sessionSignups',
    id: signup.id,
  })
  assertResponse(signupDetails)
  expect(signupDetails.record.response).toBe('maybe')
  expect(signupDetails.record.session).toBe(session.id)
  expect(signupDetails.relations).toEqual({
    session: 'sessions',
    user: 'users',
  })
  await assert.rejects(() =>
    AdminManager.onGetRecycleRecord(regular, { table: 'users', id: deleted.id })
  )
  await assert.rejects(() =>
    AdminManager.onGetRecycleRecord(admin, { table: 'users', id: adminUser.id })
  )
  await assert.rejects(() =>
    AdminManager.onGetRecycleRecord(admin, { table: 'sessions', id: 'missing' })
  )
  const invalid: unknown = { table: '__proto__', id: 'invalid' }
  expect(isRecycleRecordRequest(invalid)).toBe(false)
})

test('pages through deleted records newest first', async () => {
  const admin = await login(createUser('recycle-page-admin', 'admin'))
  const deleted = ['recycle-page-a', 'recycle-page-b', 'recycle-page-c'].map(
    (name, index) => {
      const user = createUser(name)
      db.update(users)
        .set({ deletedAt: new Date(Date.UTC(2100, 0, 3 - index)) })
        .where(eq(users.id, user.id))
        .run()
      return user
    }
  )
  const first = await AdminManager.onGetRecycleBin(admin, {
    offset: 0,
    limit: 2,
  })
  assertResponse(first)
  const second = await AdminManager.onGetRecycleBin(admin, {
    offset: 2,
    limit: 1,
  })
  assertResponse(second)
  expect(first.total).toBe(second.total)
  expect([...first.items, ...second.items].map(item => item.id)).toEqual(
    deleted.map(user => user.id)
  )
  expect(first.items[0].title).toBe(deleted[0].firstName)
  for (const request of [
    { offset: -1, limit: 10 },
    { offset: 0, limit: 0 },
    { offset: 0, limit: RECYCLE_MAX_PAGE_SIZE + 1 },
    { offset: 0.5, limit: 10 },
  ])
    await assert.rejects(() => AdminManager.onGetRecycleBin(admin, request))
})

test('permanently deletes a session that has date votes', async () => {
  const admin = await login(createUser('recycle-vote-admin', 'admin'))
  const voter = createUser('recycle-vote-voter')
  const session = db
    .insert(sessions)
    .values({ name: 'Voted session', deletedAt: new Date() })
    .returning()
    .get()
  db.insert(schema.sessionDateVotes)
    .values({ session: session.id, user: voter.id, dates: [Date.now()] })
    .run()
  assertResponse(
    await AdminManager.onMutateRecycleBin(admin, {
      table: 'sessions',
      id: session.id,
      action: 'delete',
    })
  )
  expect(
    db.select().from(sessions).where(eq(sessions.id, session.id)).get()
  ).toBeUndefined()
  expect(
    db
      .select()
      .from(schema.sessionDateVotes)
      .where(eq(schema.sessionDateVotes.session, session.id))
      .all()
  ).toEqual([])
})

test('reports a recycle bin change only when deleted records change', () => {
  const user = createUser('recycle-signature-user')
  AdminManager.recycleBinChanged()
  db.update(users)
    .set({ firstName: 'Renamed' })
    .where(eq(users.id, user.id))
    .run()
  expect(AdminManager.recycleBinChanged()).toBe(false)
  db.update(users)
    .set({ deletedAt: new Date() })
    .where(eq(users.id, user.id))
    .run()
  expect(AdminManager.recycleBinChanged()).toBe(true)
  expect(AdminManager.recycleBinChanged()).toBe(false)
  db.update(users).set({ deletedAt: null }).where(eq(users.id, user.id)).run()
  expect(AdminManager.recycleBinChanged()).toBe(true)
})

test('notifies other admins after a recycle bin mutation, skipping the actor', async () => {
  const admin = await login(createUser('recycle-notify-admin', 'admin'))
  const user = createUser('recycle-notify-user')
  db.update(users)
    .set({ deletedAt: new Date() })
    .where(eq(users.id, user.id))
    .run()
  notifyRecycleBin.mockClear()
  assertResponse(
    await AdminManager.onMutateRecycleBin(admin, {
      table: 'users',
      id: user.id,
      action: 'restore',
    })
  )
  expect(notifyRecycleBin).toHaveBeenCalledWith(admin)
})
