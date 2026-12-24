import loc from '@common/locale/locales'
import type { ApiToken } from '@common/models/apiToken'
import { afterAll, expect, setSystemTime, test } from 'bun:test'
import express from 'express'
import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { brotliCompressSync } from 'node:zlib'
import { createStaticRouter } from '../backend/src/endpoints/static'
import ApiTokenManager from '../backend/src/managers/apiToken.manager'
import turbo from './fixtures/webhook-turbo.json'
import { setupHttp, webhook } from './http'
import { apiTokenSockets, flushApiTokens } from './setup'
import * as api from './utils'

const request = setupHttp()

const root = await mkdtemp(path.join(tmpdir(), 'chugmania-'))
await Bun.write(root + '/assets/app.js', 'original')
await Bun.write(root + '/assets/app.js.br', brotliCompressSync('compressed'))
const requestFile = setupHttp(express().use(createStaticRouter(root)))
afterAll(() => rm(root, { recursive: true }))

test('calendar links reuse a private token until revoked and encode attendee responses', async () => {
  const owner = await api.createUser('calendar-owner')
  const { socket, emit } = await api.listen(owner, apiTokenSockets)
  const voter = await api.createUser('calendar#guest')
  const id = await api.createSession(await api.adminSocket(), [
    { id: voter.id, response: 'maybe' },
    { id: owner.id, response: 'no' },
    await api.createUser('calendar-yes'),
    await api.createUser('calendar invalid'),
  ])
  const calendar = () => ApiTokenManager.onGetCalendarUrl(socket)
  const first = await calendar()
  api.assertResponse(first)
  expect(first.created).toBe(true)
  expect(first.path).toStartWith('/api/sessions/calendar.ics?token=')
  expect(await calendar()).toEqual({ ...first, created: false })
  const feed = () => request(first.path)
  expect((await request('/api/sessions/calendar.ics')).status).toBe(401)
  const response = await feed()
  expect(response.status).toBe(200)
  expect(response.headers.get('content-type')).toContain('text/calendar')
  const feedText = (await response.text()).replace(/\r\n[ \t]/g, '')
  expect(feedText).not.toContain('\r\nMETHOD:')
  const events = feedText.split('BEGIN:VEVENT')
  const event = events.find(row => row.includes('UID:' + id + '@chugmania'))
  const attendees = event?.match(/^ATTENDEE;.+/gm)
  expect(attendees).toHaveLength(3)
  for (const [address, status] of [
    ['calendar-owner', 'DECLINED'],
    ['calendar%23guest', 'TENTATIVE'],
    ['calendar-yes', 'ACCEPTED'],
  ]) {
    const line = attendees?.find(row =>
      row.endsWith('mailto:' + address + '@example.test')
    )
    expect(line).toContain(
      `PARTSTAT=${status};CN="${decodeURIComponent(address)}"`
    )
    expect(line).toContain('RSVP=FALSE')
  }
  await flushApiTokens()
  const tokens = emit.mock.lastCall?.[1]
  assert(Array.isArray(tokens))
  expect(tokens).toMatchObject([
    { user: owner.id, name: 'calendar', expiresAt: null },
  ])
  const [token] = tokens as ApiToken[]
  await api.revokeToken(socket, token.id)
  expect((await feed()).status).toBe(401)
  const replacement = await calendar()
  api.assertResponse(replacement)
  expect(replacement.created).toBe(true)
  expect(replacement.path).not.toBe(first.path)
})

test('webhooks validate rosters and bind retries to the capture owner across a merge', async () => {
  setSystemTime(new Date('2032-04-15T12:00:00Z'))
  const admin = await api.adminSocket()
  const upcoming = new Date(Date.now() + 3600000)
  const session = await api.createSession(admin, [], upcoming)
  const owner = await api.createUser('http-owner')
  const kept = await api.createUser('http-kept')
  const ownerSocket = await api.login(owner)
  const plugin = (await api.createToken(ownerSocket)).value
  const other = (await api.createToken(await api.login(kept))).value
  const gameId = Bun.randomUUIDv7()
  const recorded = turbo.find(row => row.type === 'start')
  assert(recorded?.players)
  const start = {
    ...recorded,
    players: recorded.players,
    eventId: Bun.randomUUIDv7(),
    game: { gameId, totalPlayers: 1 },
    map: null,
    occurredAt: new Date().toISOString(),
  }
  const post = (token?: string, event = start, body?: string) =>
    webhook(request, token, event, body)
  expect((await post()).status).toBe(401)
  expect((await post(String(ownerSocket.handshake.auth.token))).status).toBe(
    401
  )
  for (const [body, code, status] of [
    ['{', 'INVALID_JSON', 400],
    [JSON.stringify({ ...start, sequence: 1 }), 'HEADER_MISMATCH', 400],
    ['x'.repeat(262145), 'BODY_TOO_LARGE', 413],
  ] satisfies [string, string, number][]) {
    const response = await post(other, start, body)
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({ code })
  }
  const early = await post(other)
  expect(early.status).toBe(503)
  expect(early.headers.get('retry-after')).toBe(upcoming.toUTCString())
  await api.editSession(admin, {
    id: session,
    date: new Date(Date.now() - 1000),
  })
  for (const [code, fields] of Object.entries({
    INVALID_EVENT: { sequence: -1 },
    INVALID_ROSTER: {
      game: { gameId, totalPlayers: 2 },
      players: [start.players[0], start.players[0]],
    },
    UNSUPPORTED_PLAYER_COUNT: { game: { gameId, totalPlayers: 3 } },
  })) {
    const response = await post(other, { ...start, ...fields })
    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({ code })
  }
  expect((await post(plugin)).status).toBe(204)
  expect((await post(other)).status).toBe(403)
  expect(
    (await post(other, { ...start, eventId: Bun.randomUUIDv7() })).status
  ).toBe(403)
  expect((await post(plugin)).status).toBe(204)
  await api.mergeUsers(admin, kept.id, owner.id)
  expect((await post(other)).status).toBe(204)
  expect((await post(plugin)).status).toBe(401)
  await api.deleteUser(admin, kept.id)
  await assert.rejects(api.mutateBin(admin, 'delete', 'users', kept.id), {
    message: loc.no.admin.recycleBin.inUse,
  })
})

test('preview routes escape text, omit deleted and cancelled laps, size PNGs and skip unrelated paths', async () => {
  const player = await api.createUser('preview-player', 'moderator')
  const socket = await api.login(player)
  const id = await api.createSession(socket, [player])
  await api.editSession(socket, {
    id,
    name: '<"Cup"> & $&',
    date: new Date('2030-06-07T17:00:00Z'),
    description: '**Race**',
  })
  const [{ id: track }] = await api.createTracks()
  const lap = { track, user: player.id }
  await api.importRows('timeEntries', [
    { ...lap, duration: 1, status: 'completed', deletedAt: new Date() },
    { ...lap, duration: 2, status: 'cancelled' },
    { ...lap, duration: 42123, status: 'completed' },
  ])
  for (const [path, field, text] of [
    ['/sessions/' + id, 'title', '&lt;&quot;Cup&quot;&gt; &amp; $&amp;'],
    [
      '/sessions/' + id + '/tournament',
      'description',
      'Fredag 7. juni 2030 kl. 19:00 · 1 påmeldt. Race',
    ],
    [
      '/tracks/' + track,
      'description',
      'Rekord 42.123 av preview-player · 1 spiller · Trackmania Turbo · Stadium',
    ],
    ['/users/' + player.id, 'title', 'preview-player'],
    ['/tracks', 'title', 'Baner'],
    ['/sessions/missing', 'title', 'Chugmania'],
    ['/', 'title', 'Chugmania'],
  ]) {
    const page = await request(path)
    expect(page.status, path).toBe(200)
    expect(page.headers.get('content-type'), path).toContain('text/html')
    const html = await page.text()
    expect(html, path).toContain(`property="og:${field}" content="${text}"`)
    const card = path === '/' ? '/index' : path
    expect(html, path).toContain(
      `property="og:image" content="https://chugmania.test/api/preview${card}.png?v=`
    )
  }
  for (const path of [
    '/@vite/client',
    '/api/unknown',
    '/frontend/App.tsx',
    '/api/preview/tracks/invalid.jpg',
  ])
    expect((await request(path)).status, path).toBe(404)
  const image = await request('/api/preview/tracks/' + track + '.png')
  expect(image.status).toBe(200)
  expect(image.headers.get('content-type')).toBe('image/png')
  const png = new DataView(await image.arrayBuffer())
  expect(png.getUint32(0)).toBe(0x89504e47)
  expect([png.getUint32(16), png.getUint32(20)]).toEqual([1200, 630])
})

test('only browsers that accept brotli get the compressed assets', async () => {
  for (const [accepted, body] of [
    ['gzip, br', 'compressed'],
    ['gzip', 'original'],
    ['gzip, br;q=0', 'original'],
  ]) {
    const response = await requestFile('/assets/app.js', {
      headers: { 'Accept-Encoding': accepted },
    })
    expect(await response.text(), accepted).toBe(body)
    expect(response.headers.get('content-type')).toContain('text/javascript')
    expect(response.headers.get('vary')).toBe('Accept-Encoding')
  }
  expect((await requestFile('/assets/missing.js')).status).toBe(404)
})
