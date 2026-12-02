import loc from '@common/locale/locales'
import {
  getTrackName,
  MAX_TRACK_NICKNAME_LENGTH,
  trackAuthorUrl,
  trackLinks,
  type Track,
} from '@common/models/track'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import assert from 'node:assert/strict'
import { tracks } from '../backend/database/schema'
import TrackSource from '../backend/database/sources/track.source'
import TrackImportManager from '../backend/src/managers/track-import.manager'
import TrackManager from '../backend/src/managers/track.manager'
import { broadcast } from '../backend/src/server'
import { db } from './setup'
import { assertResponse, createTracks, createUser, login } from './utils'

type Routes = Record<string, () => Response>

const json = (body: unknown) => () => Response.json(body)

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

function serve(routes: Routes) {
  return spyOn(globalThis, 'fetch').mockImplementation(
    mock((input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : String(input)
      const route = Object.entries(routes).find(([prefix]) =>
        url.startsWith(prefix)
      )
      return Promise.resolve(
        route ? route[1]() : new Response(null, { status: 404 })
      )
    }) as unknown as typeof fetch
  )
}

async function importTrack(email: string, url: string) {
  const socket = await login({ email })
  return TrackImportManager.onImportTrack(socket, {
    type: 'ImportTrackRequest',
    url,
  })
}

function storedTrack(id: string): Track | undefined {
  return db.select().from(tracks).where(eq(tracks.id, id)).get()
}

afterEach(() => mock.restore())

describe('importing tracks from links', () => {
  const moderator = createUser('import-moderator', 'moderator')
  const player = createUser('import-player')

  test.serial('stores every Exchange field and broadcasts it', async () => {
    serve({
      'https://trackmania.exchange/api/maps?id=372390': json({
        More: false,
        Results: [exchangeMap],
      }),
    })

    const response = await importTrack(
      moderator.email,
      'https://trackmania.exchange/mapshow/372390'
    )
    assertResponse(response)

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
    expect(storedTrack(response.track.id)).toEqual(response.track)
    expect(trackAuthorUrl(response.track)).toBe(
      'https://trackmania.exchange/usershow/133974'
    )
    expect(trackLinks(response.track)).toEqual({
      page: 'https://trackmania.exchange/mapshow/372390',
      viewer: 'https://3d.gbx.tools/view/map?mx=TM2020&id=372390',
      download: 'https://trackmania.exchange/mapgbx/372390',
    })
    expect(broadcast).toHaveBeenLastCalledWith(
      'all_tracks',
      expect.arrayContaining([response.track])
    )
  })

  test.serial('rejects a track that is already added', async () => {
    serve({
      'https://trackmania.exchange/api/maps?id=372390': json({
        Results: [exchangeMap],
      }),
    })

    await assert.rejects(
      importTrack(
        moderator.email,
        'https://trackmania.exchange/maps/372390/carcoaster'
      ),
      { message: loc.no.tracks.import.alreadyExists('CarCoaster') }
    )
  })

  test.serial('fills only the empty values of a known track', async () => {
    const [known] = db
      .update(tracks)
      .set({
        author: 'Kept author',
        authorId: null,
        exchangeId: null,
        totalLaps: null,
        bronzeMedalMs: null,
      })
      .where(eq(tracks.uid, exchangeMap.MapUid))
      .returning()
      .all()
    serve({
      'https://trackmania.exchange/api/maps?id=372390': json({
        Results: [exchangeMap],
      }),
    })

    const response = await importTrack(
      moderator.email,
      'https://trackmania.exchange/mapshow/372390'
    )
    assertResponse(response)

    expect(response.created).toBe(false)
    expect(response.track).toMatchObject({
      id: known.id,
      author: 'Kept author',
      authorId: null,
      exchangeId: 372390,
      totalLaps: 6,
      bronzeMedalMs: 803000,
    })
    expect(broadcast).toHaveBeenLastCalledWith(
      'all_tracks',
      expect.arrayContaining([response.track])
    )
  })

  test.serial('restores a deleted track with fresh metadata', async () => {
    const [deleted] = db
      .update(tracks)
      .set({ deletedAt: new Date(), name: 'Old name' })
      .where(eq(tracks.uid, exchangeMap.MapUid))
      .returning()
      .all()
    serve({
      'https://trackmania.exchange/api/maps?id=372390': json({
        Results: [exchangeMap],
      }),
    })

    const response = await importTrack(
      moderator.email,
      'https://trackmania.exchange/mapshow/372390'
    )
    assertResponse(response)

    expect(response.track.id).toBe(deleted.id)
    expect(storedTrack(deleted.id)).toMatchObject({
      name: 'CarCoaster',
      deletedAt: null,
    })
  })

  test('looks up trackmania.com links on Exchange by uid', async () => {
    const uid = 'a22v0nplKvkZ7pRNLYekEz4C14m'
    serve({
      [`https://trackmania.exchange/api/maps?uid=${uid}`]: json({
        Results: [{ ...exchangeMap, MapUid: uid, Name: 'Mount Stratos' }],
      }),
    })

    const response = await importTrack(
      moderator.email,
      `https://www.trackmania.com/tracks/${uid}`
    )
    assertResponse(response)

    expect(response.track).toMatchObject({ uid, name: 'Mount Stratos' })
  })

  test('falls back to trackmania.io when Exchange lacks the map', async () => {
    const uid = 'OfficialCampaignUid0000000'
    serve({
      'https://trackmania.exchange/api/maps': json({ Results: [] }),
      [`https://trackmania.io/api/map/${uid}`]: json({
        mapUid: uid,
        mapId: 'c3924ff4-560c-43d2-9528-e649df13480b',
        name: '$o$C00Fall $fff2026 - 01',
        mapType: 'TrackMania\\TM_Race',
        collectionName: 'Stadium',
        authorScore: 23001,
        goldScore: 25000,
        silverScore: 28000,
        bronzeScore: 35000,
        authorplayer: { name: 'Nadeo' },
      }),
    })

    const response = await importTrack(
      moderator.email,
      `https://www.trackmania.com/tracks/${uid}`
    )
    assertResponse(response)

    expect(response.track).toMatchObject({
      game: 'next',
      uid,
      name: 'Fall 2026 - 01',
      author: 'Nadeo',
      authorId: null,
      exchangeId: null,
      authorMedalMs: 23001,
      bronzeMedalMs: 35000,
    })
  })

  test('reports a Turbo link without a map as not found', async () => {
    serve({
      'https://players.turbo.trackmania.com/': () =>
        new Response(null, { status: 302, headers: { Location: '/pc/maps' } }),
    })

    await assert.rejects(
      importTrack(
        moderator.email,
        'https://players.turbo.trackmania.com/pc/maps/missing'
      ),
      { message: loc.no.tracks.import.notFound }
    )
  })

  test('falls back to trackmania.io when Exchange is down', async () => {
    const uid = 'ExchangeDownUid00000000000'
    serve({
      'https://trackmania.exchange/': () => new Response(null, { status: 503 }),
      [`https://trackmania.io/api/map/${uid}`]: json({
        mapUid: uid,
        name: 'Backup',
      }),
    })

    const response = await importTrack(
      moderator.email,
      `https://www.trackmania.com/tracks/${uid}`
    )
    assertResponse(response)

    expect(response.track).toMatchObject({ uid, name: 'Backup' })
  })

  test('rejects links from other sites without fetching', async () => {
    const fetchSpy = serve({})

    for (const url of [
      'https://example.com/tracks/abc',
      'https://trackmania.exchange/usershow/1',
      'not a link',
    ])
      await assert.rejects(importTrack(moderator.email, url), {
        message: loc.no.tracks.import.unsupportedLink,
      })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test('only admins and moderators can import tracks', async () => {
    const fetchSpy = serve({})

    await assert.rejects(
      importTrack(player.email, 'https://trackmania.exchange/mapshow/1')
    )
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

async function setNickname(email: string, id: string, nickname: string | null) {
  const socket = await login({ email })
  return TrackManager.onEditTrack(socket, {
    type: 'EditTrackRequest',
    id,
    nickname,
  })
}

describe('track nicknames', () => {
  const moderator = createUser('nickname-moderator', 'moderator')
  const player = createUser('nickname-player')
  const [track] = createTracks()

  test.serial('moderators name a track and everyone sees it', async () => {
    const response = await setNickname(moderator.email, track.id, '  Loopen ')
    assertResponse(response)

    expect(response.track).toMatchObject({ name: '001', nickname: 'Loopen' })
    expect(getTrackName(response.track)).toBe('Loopen')
    expect(TrackSource.getActiveById(track.id)?.nickname).toBe('Loopen')
    expect(broadcast).toHaveBeenLastCalledWith(
      'all_tracks',
      expect.arrayContaining([response.track])
    )
  })

  test.serial('an empty nickname falls back to the real name', async () => {
    const response = await setNickname(moderator.email, track.id, '   ')
    assertResponse(response)

    expect(response.track.nickname).toBeNull()
    expect(getTrackName(response.track)).toBe('001')
  })

  test('rejects nicknames that are too long', async () => {
    await assert.rejects(
      setNickname(
        moderator.email,
        track.id,
        'x'.repeat(MAX_TRACK_NICKNAME_LENGTH + 1)
      ),
      { message: loc.no.tracks.nickname.tooLong(MAX_TRACK_NICKNAME_LENGTH) }
    )
  })

  test('rejects unknown tracks', async () => {
    await assert.rejects(setNickname(moderator.email, 'missing-track', 'Nope'))
  })

  test('players cannot set nicknames', async () => {
    await assert.rejects(setNickname(player.email, track.id, 'Mine'))
    expect(TrackSource.getActiveById(track.id)?.nickname).not.toBe('Mine')
  })
})

async function deleteTrack(email: string, id: string) {
  const socket = await login({ email })
  return TrackManager.onDeleteTrack(socket, { type: 'DeleteTrackRequest', id })
}

describe('deleting tracks', () => {
  const admin = createUser('delete-track-admin', 'admin')
  const moderator = createUser('delete-track-moderator', 'moderator')
  const player = createUser('delete-track-player')
  const [byModerator, byAdmin] = createTracks(2)

  test.serial(
    'moderators soft delete a track and everyone sees it',
    async () => {
      assertResponse(await deleteTrack(moderator.email, byModerator.id))

      expect(TrackSource.getActiveById(byModerator.id)).toBeUndefined()
      const stored = db
        .select()
        .from(tracks)
        .where(eq(tracks.id, byModerator.id))
        .get()
      expect(stored?.deletedAt).toBeInstanceOf(Date)
      expect(broadcast).toHaveBeenLastCalledWith(
        'all_tracks',
        expect.arrayContaining([stored])
      )
    }
  )

  test.serial('a deleted track cannot be deleted again', async () => {
    await assert.rejects(deleteTrack(moderator.email, byModerator.id), {
      message: loc.no.error.messages.not_in_db(byModerator.id),
    })
  })

  test('admins can delete tracks', async () => {
    assertResponse(await deleteTrack(admin.email, byAdmin.id))
    expect(TrackSource.getActiveById(byAdmin.id)).toBeUndefined()
  })

  test('players cannot delete tracks', async () => {
    const [track] = createTracks()
    await assert.rejects(deleteTrack(player.email, track.id))
    expect(TrackSource.getActiveById(track.id)).toBeDefined()
  })
})

describe('restoring tracks', () => {
  test('a new author replaces the old author profile link', () => {
    const seeded = TrackSource.create({
      game: 'turbo',
      level: 'red',
      name: '125',
      author: 'Old author',
      authorId: 'old-author',
      authorMedalMs: 9000,
      deletedAt: new Date(),
    })

    const restored = TrackManager.restoreOrCreate({
      game: 'turbo',
      level: 'red',
      name: '125',
      uid: 'restore-author-uid',
      author: 'Nadeo',
      authorId: null,
      authorMedalMs: null,
    })

    expect(restored).toMatchObject({
      id: seeded.id,
      author: 'Nadeo',
      authorId: null,
      authorMedalMs: 9000,
      deletedAt: null,
    })
  })
})
