import loc from '@common/locale/locales'
import type {
  RecycleRecordRequest,
  RecycleTable,
} from '@common/models/recycleBin'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import AdminManager from '../backend/src/managers/admin.manager'
import SessionManager from '../backend/src/managers/session.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import type { TypedSocket } from '../backend/src/server'
import { latest, notifyRecycleBin } from './setup'
import * as api from './utils'

const inUse = { message: loc.no.admin.recycleBin.inUse }
const deletedParent = { message: loc.no.admin.recycleBin.deletedParent }

test('only admins can inspect and restore deleted users, without password hashes', async () => {
  setSystemTime(new Date('2100-01-01'))
  const admin = await api.adminSocket()
  const player = await api.loginAs('bin-player')
  const deleted = await api.createUsers(['bin-first', 'bin-last'])
  for (const user of deleted) {
    await api.deleteUser(admin, user.id)
    setSystemTime(Date.now() + 1000)
  }
  const page = (offset: number, socket = admin) =>
    AdminManager.onGetRecycleBin(socket, { offset, limit: 1 })
  await assert.rejects(page(0, player), api.denied)
  await assert.rejects(page(-1), {
    message: loc.no.error.messages.invalid_request('RecyclePageRequest'),
  })
  for (const [offset, user] of deleted.toReversed().entries()) {
    const result = await page(offset)
    api.assertResponse(result)
    expect(result.items).toMatchObject([{ id: user.id, title: user.firstName }])
    expect(JSON.stringify(result.items)).not.toContain('passwordHash')
  }
  const { id, email } = deleted[1]
  const restore = (socket = admin) =>
    api.mutateBin(socket, 'restore', 'users', id)
  const record: RecycleRecordRequest = { table: 'users', id }
  await assert.rejects(
    AdminManager.onGetRecycleRecord(player, record),
    api.denied
  )
  const details = await AdminManager.onGetRecycleRecord(admin, record)
  api.assertResponse(details)
  expect(details.record.email).toBe(email)
  expect(details.record).not.toHaveProperty('passwordHash')
  await assert.rejects(restore(player), api.denied)
  notifyRecycleBin.mockClear()
  await restore()
  expect(latest('all_users').find(u => u.id === id)?.deletedAt).toBeNull()
  expect(notifyRecycleBin).toHaveBeenCalledWith(admin)
  const missing = { message: loc.no.admin.recycleBin.missing }
  await assert.rejects(restore(), missing)
  await assert.rejects(api.mutateBin(admin, 'delete', 'users', id), missing)
})

async function bin(socket: TypedSocket) {
  const page = await AdminManager.onGetRecycleBin(socket, {
    offset: 0,
    limit: 200,
  })
  api.assertResponse(page)
  return page.items
}

test('deleted laps show their time and can be restored or purged', async () => {
  const admin = await api.adminSocket()
  const id = Bun.randomUUIDv7()
  const user = (await api.createUser('bin-driver')).id
  const remove = () => api.editLap(admin, { id, deletedAt: new Date() })
  const listed = async () =>
    (await bin(admin)).find(row => row.table === 'timeEntries' && row.id === id)
  await api.postLap(admin, { id, user, duration: 42123 })
  await remove()
  expect((await listed())?.title).toContain('42.123')
  await api.mutateBin(admin, 'restore', 'timeEntries', id)
  expect(latest('all_time_entries').find(l => l.id === id)).toMatchObject({
    user,
    duration: 42123,
    deletedAt: null,
  })
  await remove()
  await api.mutateBin(admin, 'delete', 'timeEntries', id)
  expect(await listed()).toBeUndefined()
})

test('cup deletion retains group names and enforces restore and purge order', async () => {
  const {
    socket,
    session,
    state,
    play,
    seededIds: players,
  } = await api.cup('bin-cup', 4, { groupsCount: 2, advancementCount: 1 })
  const groupId = state().groups[0].id
  const { id: matchId, user2 } = state().matches[0]
  assert(user2)
  const rename = (name: string) =>
    TournamentManager.onRenameGroup(socket, { session, groupId, name })
  await assert.rejects(rename(' '), {
    message: loc.no.tournament.invalidGroupName,
  })
  await rename(' Pool A ').then(api.assertResponse)
  expect(state().groups[0].name).toBe('Pool A')
  await play('group', ...players.slice(0, 2))
  const track = state().config.tieBreakerTrack
  assert(track)
  const previous = new Set((await bin(socket)).map(row => row.id))
  const deleteCup = () =>
    TournamentManager.onDelete(socket, {
      session,
      deleteRelatedResults: true,
    }).then(api.assertResponse)
  await deleteCup()
  const removed = await TournamentManager.onGet(socket, { session })
  api.assertResponse(removed)
  expect(removed.details).toBeNull()
  await SessionManager.onDeleteSession(socket, {
    type: 'DeleteSessionRequest',
    id: session,
  }).then(api.assertResponse)
  const added = (await bin(socket)).filter(row => !previous.has(row.id))
  const ids = (table: RecycleTable) =>
    added.filter(row => row.table === table).map(row => row.id)
  expect(ids('sessions')).toEqual([session])
  expect(ids('matches')).toContain(matchId)
  expect(ids('sessionSignups')).toHaveLength(4)
  expect(ids('tournamentPlayers')).toHaveLength(4)
  expect(ids('tournaments')).toHaveLength(1)
  expect(ids('tournamentMatches')).toHaveLength(3)
  expect(ids('tournamentMatchSlots')).toHaveLength(6)
  expect(ids('tournamentStages').length).toBeGreaterThan(0)
  expect(added.find(i => i.id === groupId)?.title).toContain('Pool A')

  const restore = (table: RecycleTable, id: string) =>
    api.mutateBin(socket, 'restore', table, id)
  const restoreAll = async (...tables: RecycleTable[]) => {
    for (const table of tables)
      for (const id of ids(table)) await restore(table, id)
  }
  await restoreAll('sessions', 'tournaments')
  await api.deleteTrack(socket, track)
  await assert.rejects(
    restore('tournamentStages', ids('tournamentStages')[0]),
    deletedParent
  )
  const purge = (table: RecycleTable, id: string) =>
    api.mutateBin(socket, 'delete', table, id)
  await assert.rejects(purge('tracks', track), inUse)
  await restore('tracks', track)
  await restoreAll(
    'sessionSignups',
    'tournamentGroups',
    'tournamentPlayers',
    'tournamentStages',
    'matches'
  )
  async function related(table: RecycleTable, field: string, value: string) {
    const children = []
    for (const id of ids(table)) {
      const result = await AdminManager.onGetRecycleRecord(socket, {
        table,
        id,
      })
      api.assertResponse(result)
      if (result.record[field] === value) children.push(id)
    }
    return children
  }
  const [fixture] = await related('tournamentMatches', 'matchId', matchId)
  assert(fixture)
  await api.deleteUser(socket, user2)
  const pending = await bin(socket)
  await assert.rejects(restore('tournamentMatches', fixture), deletedParent)
  expect(await bin(socket)).toEqual(pending)
  await restore('users', user2)
  await restoreAll('tournamentMatches')
  const restored = await api.getCup(socket, session)
  expect(restored.matches.map(m => m.id).sort()).toEqual(ids('matches').sort())
  expect(restored.progress.groupDecided).toBe(2)
  expect(restored.groups.find(g => g.id === groupId)?.name).toBe('Pool A')
  const slots = new Set(ids('tournamentMatchSlots'))
  expect((await bin(socket)).some(row => slots.has(row.id))).toBe(false)
  await deleteCup()
  for (const [table, field, value, count] of [
    ['tournamentMatchSlots', 'kind', 'player', 4],
    ['tournamentMatches', 'groupId', groupId, 1],
    ['tournamentPlayers', 'groupId', groupId, 2],
  ] satisfies [RecycleTable, string, string, number][]) {
    const children = await related(table, field, value)
    expect(children, table).toHaveLength(count)
    for (const id of children) await purge(table, id)
  }
  await assert.rejects(purge('tournamentGroups', groupId), inUse)
  const user = players[0]
  await api.deleteUser(socket, user)
  await assert.rejects(purge('users', user), inUse)
}, 60000)

test('extended draft rounds require powers of two and prevent permanent track deletion', async () => {
  const socket = await api.adminSocket()
  const session = await api.createSession(socket)
  const [{ id }, tie] = await api.createTracks(2)
  const draft = await TournamentManager.onCreate(socket, { session })
  api.assertResponse(draft)
  assert(draft.details?.configKey)
  const { config, configKey } = draft.details
  const assign = (stage: string) =>
    TournamentManager.onUpdate(socket, {
      configKey,
      config: {
        ...config,
        stageTracks: { [stage]: [id] },
        tieBreakerTrack: tie.id,
      },
    })
  await assert.rejects(assign('round_33'), {
    message: loc.no.tournament.invalid,
  })
  await assign('round_32').then(api.assertResponse)
  expect(
    (await api.getCup(socket, session)).config.stageTracks.round_32
  ).toEqual([id])
  await api.deleteTrack(socket, id)
  await assert.rejects(api.mutateBin(socket, 'delete', 'tracks', id), inUse)
})

test('dependent signups block deletion but date votes are removed with a session', async () => {
  const admin = await api.adminSocket()
  const voter = await api.createUser('bin-voter')
  const session = await api.createPoll(admin, [1, 2])
  await api.vote(await api.login(voter), session, [1])
  const id = latest('all_sessions').find(s => s.id === session)?.signups[0].id
  assert(id)
  await SessionManager.onDeleteSession(admin, {
    type: 'DeleteSessionRequest',
    id: session,
  }).then(api.assertResponse)
  const remove = () => api.mutateBin(admin, 'delete', 'sessions', session)
  const signup = (action: 'delete' | 'restore') =>
    api.mutateBin(admin, action, 'sessionSignups', id)
  const details = await AdminManager.onGetRecycleRecord(admin, {
    table: 'sessionSignups',
    id,
  })
  api.assertResponse(details)
  expect(details.relations).toEqual({ session: 'sessions', user: 'users' })
  await assert.rejects(signup('restore'), deletedParent)
  await assert.rejects(remove(), inUse)
  await signup('delete')
  await remove()
  await SessionManager.onCreateSession(admin, {
    type: 'CreateSessionRequest',
    id: session,
    name: 'Reused ID',
    date: new Date(0),
  }).then(api.assertResponse)
  expect(latest('all_sessions').find(s => s.id === session)?.dateVotes).toEqual(
    []
  )
}, 15000)
