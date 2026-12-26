import loc from '@common/locale/locales'
import type { UserInfo } from '@common/models/user'
import { expect, test } from 'bun:test'
import assert from 'node:assert/strict'
import AuthManager from '../backend/src/managers/auth.manager'
import UserManager, { DEV_ADMIN } from '../backend/src/managers/user.manager'
import { latest } from './setup'
import * as api from './utils'

test('registration rejects elevated roles and duplicate emails', async () => {
  const player = await api.loginAs('registration-player')
  for (let restart = 0; restart < 2; restart++)
    await UserManager.ensureDevAdmin()
  const dev = await api.login(DEV_ADMIN, DEV_ADMIN.password)
  const mod = await api.login(
    await api.register(dev, 'registration-mod', 'moderator')
  )
  const socket = api.createTestSocket('anonymous')
  for (const role of ['admin', 'moderator'] satisfies UserInfo['role'][])
    for (const actor of [socket, player, mod])
      await assert.rejects(api.register(actor, 'new', role), api.denied)
  const user = await api.register(socket, 'new')
  expect(user.role).toBe('user')
  await assert.rejects(api.register(socket, 'new'), {
    message: loc.no.error.messages.email_already_exists,
  })
  const auth = await AuthManager.refreshToken(await api.login(user))
  api.assertResponse(auth)
  expect(auth.userId).toBe(user.id)
})

test('profile changes require the current password or administrator access', async () => {
  const user = await api.createUser('profile')
  const player = await api.login(user)
  const peer = await api.createUser('profile-peer')
  const edit = { lastName: 'Racer', password: 'wrong' }
  await assert.rejects(
    api.editUser(player, { ...edit, id: peer.id }),
    api.denied
  )
  await assert.rejects(api.editUser(player, { ...edit, id: user.id }), {
    message: loc.no.error.messages.incorrect_password,
  })
  await api.editUser(await api.adminSocket(), { ...edit, id: peer.id })
  const profile = (id: string) => latest('all_users').find(u => u.id === id)
  expect(profile(peer.id)?.lastName).toBe('Racer')
  const newPassword = 'updated-password'
  await api.editUser(player, {
    id: user.id,
    password: api.PASSWORD,
    newPassword,
    lastName: 'Driver',
    role: 'admin',
  })
  expect(profile(user.id)).toMatchObject({ lastName: 'Driver', role: 'user' })
  const [event, data] = player.emit.mock.lastCall ?? []
  expect(event).toBe('user_data')
  expect(data).toMatchObject({ success: true, userId: user.id })
  expect(data).toHaveProperty('token', expect.any(String))
  await assert.rejects(api.login(user), {
    message: loc.no.error.messages.incorrect_login,
  })
  await api.login(user, newPassword)
}, 15000)

test('admin merges preserve signups and results unless players raced each other', async () => {
  const admin = await api.adminSocket()
  const kept = await api.createUser('merge-kept')
  const source = kept.id
  const duplicate = await api.createUser('merge-duplicate')
  const target = duplicate.id
  const other = await api.createUser('merge-other', 'moderator')
  const player = await api.login(kept)
  await api.editUser(admin, { id: target, lastName: 'Racer' })
  const session = await api.createPoll(admin, [1, 2, 3])
  const moved = await api.createPoll(admin, [1, 2, 3])
  const guest = await api.login(duplicate)
  await api.vote(player, session, [1])
  await api.vote(guest, session, [2])
  await api.vote(guest, moved, [3])
  await api.editSession(admin, {
    id: session,
    status: 'confirmed',
    date: new Date(1),
  })
  const lap = { session, user: target, duration: 60000 }
  await assert.rejects(api.postLap(player, lap), api.denied)
  await api.postLap(admin, lap)
  const { id } = await api.createMatch(admin, session, {
    user1: other.id,
    user2: target,
    status: 'completed',
    winner: target,
  })
  for (const actor of [player, await api.login(other)])
    await assert.rejects(api.mergeUsers(actor, source, target), api.denied)
  await assert.rejects(api.mergeUsers(admin, source, source), {
    message: loc.no.user.merge.error.same_user,
  })
  await api.mergeUsers(admin, source, target)
  const stats = latest('all_achievements').stats
  expect(stats[source]?.results).toBe(2)
  expect(stats[target]).toBeUndefined()
  expect(latest('all_sessions').find(s => s.id === moved)).toMatchObject({
    signups: [{ user: { id: source, lastName: 'Racer' }, response: 'maybe' }],
    dateVotes: [{ user: { id: source }, dates: [3] }],
  })
  expect(latest('all_sessions').find(s => s.id === session)).toMatchObject({
    signups: [{ user: { id: source }, response: 'yes' }],
    dateVotes: [{ dates: [1] }],
  })
  expect(
    latest('all_time_entries').find(l => l.session === session)?.user
  ).toBe(source)
  expect(latest('all_matches').find(m => m.id === id)).toMatchObject({
    user2: source,
    winner: source,
  })
  expect(latest('all_users').some(u => u.id === target)).toBe(false)
  await assert.rejects(api.mergeUsers(admin, source, other.id), {
    message: loc.no.user.merge.error.shared_match,
  })
})
