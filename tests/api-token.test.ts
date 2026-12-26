import loc from '@common/locale/locales'
import {
  isApiTokenExpired,
  MAX_API_TOKENS,
  type ApiToken,
} from '@common/models/apiToken'
import { expect, setSystemTime, test } from 'bun:test'
import assert from 'node:assert/strict'
import ApiTokenManager from '../backend/src/managers/apiToken.manager'
import AuthManager from '../backend/src/managers/auth.manager'
import type { TypedSocket } from '../backend/src/server'
import { setupHttp } from './http'
import { apiTokenSockets, flushApiTokens } from './setup'
import * as api from './utils'

const reveal = (socket: TypedSocket, id: string) =>
  ApiTokenManager.onRevealApiToken(socket, { type: 'ApiTokenRequest', id })

const http = setupHttp()
const access = async (token: string) =>
  (
    await http('/api/sessions/calendar.ics', {
      headers: { Authorization: 'Bearer ' + token },
    })
  ).status

test('only owners reveal tokens, admins can revoke and peers get no updates', async () => {
  const owner = await api.createUser('token-owner')
  const admin = await api.createUser('token-admin', 'admin')
  const peer = await api.createUser('token-peer')
  const [mine, boss, other] = await Promise.all(
    [owner, admin, peer].map(user => api.listen(user, apiTokenSockets))
  )
  const { token, value } = await api.createToken(mine.socket)
  await flushApiTokens()
  expect(mine.emit).toHaveBeenCalledWith('api_tokens', [token])
  expect(boss.emit).toHaveBeenCalledWith(
    'api_tokens',
    expect.arrayContaining([token])
  )
  expect(JSON.stringify(token)).not.toContain(value)
  expect(other.emit).not.toHaveBeenCalled()
  const revealed = await reveal(mine.socket, token.id)
  api.assertResponse(revealed)
  expect(revealed.value).toBe(value)
  for (const { socket } of [boss, other])
    await assert.rejects(reveal(socket, token.id), api.denied)
  await assert.rejects(api.revokeToken(other.socket, token.id), api.denied)
  await api.revokeToken(boss.socket, token.id)
  await flushApiTokens()
  expect(mine.emit).toHaveBeenLastCalledWith('api_tokens', [], 'Plugin')
  expect(boss.emit).toHaveBeenLastCalledWith(
    'api_tokens',
    expect.not.arrayContaining([expect.objectContaining({ id: token.id })])
  )
  expect(other.emit).not.toHaveBeenCalled()
  expect(await access(value)).toBe(401)
})

test('Oslo expiry and token visibility follow demotion, deletion, restoration and merge', async () => {
  setSystemTime(new Date('2030-03-15T23:30:00+01:00'))
  const owner = await api.createUser('token-role', 'admin')
  const { socket, emit } = await api.listen(owner, apiTokenSockets)
  const admin = await api.createUser('token-editor', 'admin')
  const { socket: editor, emit: updates } = await api.listen(
    admin,
    apiTokenSockets
  )
  const { token, value } = await api.createToken(socket, 'Spring')
  expect(token.expiresAt).toBe(Date.parse('2030-04-14T23:30:00+02:00'))
  expect(await access(value)).toBe(200)
  for (const bad of ['bad', value + 'x', String(socket.handshake.auth.token)])
    expect(await access(bad)).toBe(401)
  const plugin = await api.login(owner)
  api.assertResponse(await AuthManager.refreshToken(plugin))
  expect(plugin.data.userId).toBe(owner.id)
  plugin.handshake.auth.token = value
  expect((await AuthManager.refreshToken(plugin)).success).toBe(false)
  expect(plugin.data.userId).toBe('')
  const peer = await api.loginAs('token-foreign')
  const foreign = await api.createToken(peer, 'Private')
  await flushApiTokens()
  expect(emit.mock.lastCall?.[1]).toContainEqual(foreign.token)
  emit.mockClear()
  await api.editUser(editor, { id: owner.id, role: 'user' })
  await flushApiTokens()
  expect(emit).toHaveBeenLastCalledWith('api_tokens', [
    expect.objectContaining({ id: token.id, lastUsedAt: Date.now() }),
  ])
  expect(await access(value)).toBe(200)
  const listed = async () => {
    await flushApiTokens()
    const [event, tokens] = updates.mock.lastCall ?? []
    expect(event).toBe('api_tokens')
    assert(Array.isArray(tokens))
    updates.mockClear()
    return tokens.some((row: ApiToken) => row.id === token.id)
  }
  expect(await listed()).toBe(true)
  await api.deleteUser(editor, owner.id)
  expect(await access(value)).toBe(401)
  expect(await listed()).toBe(false)
  await api.mutateBin(editor, 'restore', 'users', owner.id)
  expect(await listed()).toBe(true)
  await api.mergeUsers(editor, admin.id, owner.id)
  expect(await listed()).toBe(false)
})

test('revocation and expiry release token names and slots', async () => {
  const socket = await api.loginAs('token-limit')
  const create = (name: string, expiresAt?: number) =>
    api.createToken(socket, name, expiresAt)
  const errors = loc.no.apiTokens.errors
  const limit = { message: errors.limitReached(MAX_API_TOKENS) }
  await assert.rejects(create(' '), { message: errors.invalidName })
  await assert.rejects(create('expired', 0), { message: errors.invalidExpiry })
  const expires = Date.now() + 60000
  const expiring = await create('Plugin', expires)
  await assert.rejects(create(' Plugin '), {
    message: errors.duplicateName,
  })
  for (let i = 1; i < MAX_API_TOKENS; i++) await create(String(i))
  expect(await access(expiring.value)).toBe(200)
  expect(isApiTokenExpired(expiring.token)).toBe(false)
  setSystemTime(expires)
  expect(isApiTokenExpired(expiring.token)).toBe(true)
  expect(await access(expiring.value)).toBe(401)
  await assert.rejects(reveal(socket, expiring.token.id), {
    message: loc.no.apiTokens.expired,
  })
  const first = await create('Plugin')
  await assert.rejects(create('extra'), limit)
  await api.revokeToken(socket, first.token.id)
  await create('Plugin')
  await assert.rejects(create('extra'), limit)
  const boss = await api.adminSocket()
  for (let i = 0; i <= MAX_API_TOKENS; i++)
    await api.createToken(boss, `Unlimited ${i}`)
})
