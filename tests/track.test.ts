import loc from '@common/locale/locales'
import {
  getTrackName,
  MAX_TRACK_NICKNAME_LENGTH,
  trackAuthorUrl,
  trackImageUrl,
  trackLinks,
} from '@common/models/track'
import { describe, expect, mock, test } from 'bun:test'
import assert from 'node:assert/strict'
import TrackImportManager from '../backend/src/managers/track-import.manager'
import TrackManager from '../backend/src/managers/track.manager'
import { type TypedSocket } from '../backend/src/server'
import { json, serve } from './downloads'
import { latest } from './setup'
import * as api from './utils'

const exchangeMap = {
  MapId: 372390,
  MapUid: 'rIQJwKkx68wvx8CNoKbsGKpmY0g',
  OnlineMapId: 'b59b8cec-ae03-4173-bbc8-b0caf49a32bc',
  Name: 'CarCoaster',
  Authors: [{ User: { UserId: 133974, Name: 'TMesports' }, Role: '' }],
  Uploader: { Name: 'TMesports' },
  MapType: 'TM_Race',
  Laps: 6,
  Medals: { Author: 534719, Gold: 567000, Silver: 642000, Bronze: 803000 },
}

function importTrack(socket: TypedSocket, url: string) {
  return TrackImportManager.onImportTrack(socket, {
    type: 'ImportTrackRequest',
    url,
  })
}

test('moderators import, rename, delete and restore the same Exchange track', async () => {
  const socket = await api.loginAs('import-mod', 'moderator')
  const viewer = await api.loginAs('import-player')
  const url = 'https://trackmania.exchange/mapshow/372390'
  const endpoint = 'https://trackmania.exchange/api/maps?id=372390'
  const serveMap = (map: typeof exchangeMap) =>
    serve({ [endpoint]: json({ Results: [map] }) })
  const fetchSpy = serveMap(exchangeMap)
  await assert.rejects(importTrack(viewer, url), api.denied)
  await assert.rejects(importTrack(socket, 'https://example.com/tracks/1'), {
    message: loc.no.tracks.import.unsupportedLink,
  })
  expect(fetchSpy).not.toHaveBeenCalled()
  const add = () => importTrack(socket, url)
  const response = await add()
  api.assertResponse(response)
  expect(response.created).toBe(true)
  expect(response.track).toMatchObject({
    game: 'next',
    platform: 'pc',
    level: 'custom',
    environment: 'Stadium',
    uid: exchangeMap.MapUid,
    mapId: exchangeMap.OnlineMapId,
    exchangeId: 372390,
    name: 'CarCoaster',
    author: 'TMesports',
    authorId: '133974',
    mapType: 'TrackMania\\TM_Race',
    authorMedalMs: 534719,
    goldMedalMs: 567000,
    silverMedalMs: 642000,
    bronzeMedalMs: 803000,
    isLaps: true,
    totalLaps: 6,
  })

  const { id } = response.track
  expect(trackLinks(response.track)?.page).toBe(url)
  expect(trackImageUrl(response.track)).toContain(exchangeMap.OnlineMapId)
  expect(trackAuthorUrl(response.track)).toEndWith('/usershow/133974')
  const current = () => latest('all_tracks').find(t => t.id === id)
  expect(current()).toEqual(response.track)
  await assert.rejects(add(), {
    message: loc.no.tracks.import.alreadyExists('CarCoaster'),
  })
  const rename = (nickname: string, actor = socket) =>
    TrackManager.onEditTrack(actor, { type: 'EditTrackRequest', id, nickname })
  await assert.rejects(rename('No', viewer), api.denied)
  await assert.rejects(api.deleteTrack(viewer, id), api.denied)
  await assert.rejects(rename('a'.repeat(MAX_TRACK_NICKNAME_LENGTH + 1)), {
    message: loc.no.tracks.nickname.tooLong(MAX_TRACK_NICKNAME_LENGTH),
  })
  for (const [name, expected] of [
    [' Loop ', 'Loop'],
    ['  ', 'CarCoaster'],
  ]) {
    const renamed = await rename(name)
    api.assertResponse(renamed)
    expect(getTrackName(renamed.track)).toBe(expected)
    expect(current()).toEqual(renamed.track)
  }
  await api.deleteTrack(socket, id)
  expect(current()?.deletedAt).toBeInstanceOf(Date)
  await assert.rejects(api.deleteTrack(socket, id), {
    message: loc.no.error.messages.not_in_db(id),
  })
  serveMap({ ...exchangeMap, Name: 'New CarCoaster' })
  const restored = await add()
  api.assertResponse(restored)
  expect(restored.track).toMatchObject({
    id,
    name: 'New CarCoaster',
    author: 'TMesports',
    deletedAt: null,
  })
})

describe('track link fallbacks', () => {
  test.each([200, 503])(
    'falls back to trackmania.io when Exchange returns no map (HTTP %i)',
    async status => {
      const uid = `OfficialCampaignUid0000${status}`
      const exchange = mock(() => Response.json({ Results: [] }, { status }))
      serve({
        'https://trackmania.exchange/api/maps': exchange,
        [`https://trackmania.io/api/map/${uid}`]: json({
          mapUid: uid,
          name: '$o$C00Fall $fff2026 - 01',
          authorplayer: { name: 'Nadeo' },
        }),
      })

      const response = await importTrack(
        await api.loginAs(`fallback-mod-${status}`, 'moderator'),
        `https://www.trackmania.com/tracks/${uid}`
      )
      api.assertResponse(response)
      expect(exchange).toHaveBeenCalledTimes(1)
      expect(response.track).toMatchObject({
        uid,
        name: 'Fall 2026 - 01',
        author: 'Nadeo',
      })
    }
  )

  test('reports a Turbo link without a map as not found', async () => {
    serve({
      'https://players.turbo.trackmania.com/': () =>
        new Response(null, { status: 302, headers: { Location: '/pc/maps' } }),
    })

    await assert.rejects(
      importTrack(
        await api.loginAs('missing-mod', 'moderator'),
        'https://players.turbo.trackmania.com/pc/maps/missing'
      ),
      { message: loc.no.tracks.import.notFound }
    )
  })
})

test('Turbo imports fill missing fields without attributing a different author', async () => {
  const maps = 'https://players.turbo.trackmania.com/ps4/maps/'
  const url = maps + 'turbo-map'
  const newUrl = maps + 'new-map'
  const html = `<meta property="og:title" content="Track #94 by A &amp; B">
 <meta property="og:description" content="Canyon track">
 <small>by <a href="/ps4/profile/author">
 Style <strong>Campaign</strong> Duration <strong>Multi-lap</strong>
 <img alt="gold_medal_icon" /><strong>1:01.234</strong>`
  const page = () => new Response(html)
  serve({ [url]: page, [newUrl]: page })
  const socket = await api.loginAs('import-turbo', 'moderator')
  const fresh = await importTrack(socket, newUrl)
  api.assertResponse(fresh)
  expect(fresh.track).toMatchObject({
    name: '094',
    author: 'A & B',
    level: 'blue',
  })
  expect(trackAuthorUrl(fresh.track)).toEndWith('/ps4/profile/author')
  const [known] = await api.createTracks(1, {
    uid: 'turbo-map',
    name: '094',
    level: 'blue',
    author: 'Original',
  })
  const result = await importTrack(socket, url)
  api.assertResponse(result)
  expect(result.created).toBe(false)
  const { track } = result
  expect(track).toMatchObject({
    id: known.id,
    name: '094',
    level: 'blue',
    author: 'Original',
    authorId: null,
    goldMedalMs: 61234,
    isLaps: true,
  })
  expect(trackLinks(track)?.page).toBe(url)
  expect(trackImageUrl(track)).toContain('ps4-maps')
  expect(trackAuthorUrl(track)).toBeUndefined()
})
