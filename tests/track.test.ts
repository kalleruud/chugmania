import loc from '@common/locale/locales'
import {
  getTrackName,
  MAX_TRACK_NICKNAME_LENGTH,
  trackAuthorUrl,
  trackLinks,
  type TrackRow,
} from '@common/models/track'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import assert from 'node:assert/strict'
import { deflateSync } from 'node:zlib'
import { tracks } from '../backend/database/schema'
import MatchSource from '../backend/database/sources/match.source'
import TimeEntrySource from '../backend/database/sources/timeEntry.source'
import TrackSource from '../backend/database/sources/track.source'
import WebhookSource from '../backend/database/sources/webhook.source'
import MinimapManager from '../backend/src/managers/minimap/minimap.manager'
import TrackImportManager from '../backend/src/managers/track-import.manager'
import TrackManager from '../backend/src/managers/track.manager'
import WebhookManager from '../backend/src/managers/webhook.manager'
import { broadcast } from '../backend/src/server'
import { db } from './setup'
import {
  assertResponse,
  createSession,
  createTracks,
  createUser,
  login,
} from './utils'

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

function storedTrack(id: string): TrackRow | undefined {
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
    const stored = storedTrack(response.track.id)
    assert(stored)
    expect(response.track).toEqual({ ...stored, metadata: null })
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
        expect.arrayContaining([{ ...stored, metadata: null }])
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

type GhostPoint = { x: number; y: number; z: number }

function u32(...values: number[]): Buffer {
  const buffer = Buffer.alloc(values.length * 4)
  values.forEach((value, i) => buffer.writeInt32LE(value | 0, i * 4))
  return buffer
}

function skippableChunk(id: number, body: Buffer): Buffer {
  return Buffer.concat([u32(id, 0x534b4950, body.length), body])
}

function packedPosition({ x, y, z }: GhostPoint): Buffer {
  const sample = Buffer.alloc(17)
  ;[x, y, z].forEach((value, i) => {
    const raw = Math.round(value / 0.002) + 0x800000
    sample[i * 3] = raw >> 16
    sample[i * 3 + 1] = raw & 255
    sample[i * 3 + 2] = (raw >> 8) & 255
  })
  return sample
}

function ghostFile(uid: string, path: GhostPoint[], checkpoints: number[]) {
  const states = Buffer.concat(path.map(packedPosition))
  const recording = Buffer.concat([
    u32(0x0a02b000, 0, 0, 100, 13, states.length),
    states,
    u32(path.length, 0, 17, path.length, ...path.map((_, i) => (i ? 100 : 0))),
  ])
  const compressed = deflateSync(recording)
  const body = Buffer.concat([
    Buffer.from(uid),
    u32(0x0303f006, 1, recording.length, compressed.length),
    compressed,
    skippableChunk(0x03092005, u32(checkpoints.at(-1) ?? 0)),
    skippableChunk(0x03092008, u32(0)),
    skippableChunk(
      0x0309200b,
      u32(checkpoints.length, ...checkpoints.flatMap(time => [time, 0]))
    ),
  ])
  return Buffer.concat([
    Buffer.from('GBX'),
    Buffer.from([6, 0]),
    Buffer.from('BUUR'),
    u32(0x03043000, 0, 1, 0),
    body,
  ])
}

function figureEight(laps: number): GhostPoint[] {
  const samplesPerLap = 200
  return Array.from({ length: laps * samplesPerLap + 1 }, (_, i) => {
    const t = (i / samplesPerLap) * Math.PI * 2 + 0.6
    return {
      x: 1000 + 300 * Math.sin(t),
      y: 20 + 10 * Math.cos(t),
      z: 1000 + 150 * Math.sin(2 * t),
    }
  })
}

describe('track minimaps', () => {
  const uid = 'chugmaniaMinimapTrack00000'
  const mapFile = `https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${uid}.Map.Gbx`

  function customTrack(trackUid: string): TrackRow {
    return TrackSource.create({
      name: '901',
      game: 'turbo',
      platform: 'pc',
      level: 'custom',
      uid: trackUid,
    })
  }

  test('draws one lap of the recorded run with a sector per checkpoint', async () => {
    const track = customTrack(uid)
    serve({
      [mapFile]: () =>
        new Response(
          ghostFile(uid, figureEight(2), [10000, 20000, 30000, 40000])
        ),
    })

    const minimap = await MinimapManager.generate(track.id)

    expect(minimap).toMatchObject({
      status: 'ready',
      sourceUrl: mapFile,
      raceTimeMs: 40000,
    })
    expect(storedTrack(track.id)).toMatchObject({ totalLaps: 2, isLaps: true })
    const enriched = (await TrackManager.getAllTracks()).find(
      t => t.id === track.id
    )
    assert(enriched?.metadata)
    const { route, lengthM, topSpeedKmh } = enriched.metadata
    expect(route[0]).toMatchObject({ kind: 'start', distanceM: 0 })
    expect(route.at(-1)?.kind).toBe('lap')
    expect(route.filter(p => p.kind === 'checkpoint')).toHaveLength(1)
    expect(
      route
        .slice(1, -1)
        .every(p => p.kind === 'point' || p.kind === 'checkpoint')
    ).toBe(true)
    for (const { x, y, z } of route) {
      expect(x).toBeWithin(690, 1311)
      expect(y).toBeWithin(9, 31)
      expect(z).toBeWithin(840, 1161)
    }
    const total = route.reduce((sum, p) => sum + p.distanceM, 0)
    expect(Math.round(total)).toBe(lengthM)
    expect(lengthM).toBeGreaterThan(1200)
    expect(topSpeedKmh).toBeGreaterThan((lengthM / 20) * 3.6)
    expect(broadcast).toHaveBeenLastCalledWith(
      'all_tracks',
      expect.arrayContaining([enriched])
    )

    await MinimapManager.generate(track.id)
    const regenerated = (await TrackManager.getAllTracks()).find(
      t => t.id === track.id
    )
    expect(regenerated?.metadata?.route).toEqual(route)
  })

  test('marks the minimap unavailable when the run jumps', async () => {
    const jumpingUid = 'chugmaniaMinimapJumping000'
    const track = customTrack(jumpingUid)
    const path = figureEight(1).map((point, i) =>
      i > 100 ? { ...point, x: point.x + 500 } : point
    )
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${jumpingUid}.Map.Gbx`]:
        () => new Response(ghostFile(jumpingUid, path, [10000, 20000])),
    })

    const minimap = await MinimapManager.generate(track.id)

    expect(minimap).toMatchObject({
      status: 'unavailable',
      lengthM: null,
      failureReason: 'Recording jumps between positions',
    })
    const enriched = (await TrackManager.getAllTracks()).find(
      t => t.id === track.id
    )
    expect(enriched?.metadata).toBeNull()
    expect(storedTrack(track.id)?.totalLaps).toBeNull()
  })

  test('does not mistake evenly spaced checkpoints for laps', async () => {
    const straightUid = 'chugmaniaMinimapStraight00'
    const track = customTrack(straightUid)
    const path = Array.from({ length: 151 }, (_, i) => ({
      x: 1000 + i,
      y: 20,
      z: 1000,
    }))
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${straightUid}.Map.Gbx`]:
        () =>
          new Response(
            ghostFile(straightUid, path, [3000, 6000, 9000, 12000, 15000])
          ),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
      lengthM: 150,
    })
    expect(storedTrack(track.id)?.totalLaps).toBeNull()
    const enriched = (await TrackManager.getAllTracks()).find(
      t => t.id === track.id
    )
    expect(enriched?.metadata?.route.at(-1)?.kind).toBe('finish')
  })

  test('rejects a run that does not match the lap count', async () => {
    const lapsUid = 'chugmaniaMinimapLapCount00'
    const track = TrackSource.create({
      name: '903',
      game: 'turbo',
      platform: 'pc',
      level: 'custom',
      uid: lapsUid,
      totalLaps: 3,
    })
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${lapsUid}.Map.Gbx`]:
        () =>
          new Response(
            ghostFile(lapsUid, figureEight(2), [10000, 20000, 30000, 40000])
          ),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'unavailable',
      failureReason: 'Checkpoints do not match the lap count',
    })
    expect(storedTrack(track.id)?.totalLaps).toBe(3)
  })

  test('reads the route again when the lap count changes during the download', async () => {
    const changingUid = 'chugmaniaMinimapLapChange0'
    const track = customTrack(changingUid)
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${changingUid}.Map.Gbx`]:
        () => {
          TrackSource.update(track.id, { totalLaps: 4 })
          return new Response(
            ghostFile(changingUid, figureEight(2), [10000, 20000, 30000, 40000])
          )
        },
    })

    expect(await MinimapManager.generate(track.id)).toBeUndefined()
    expect(
      (await TrackManager.getAllTracks()).find(t => t.id === track.id)?.metadata
    ).toBeNull()
    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
    })
    expect(storedTrack(track.id)?.totalLaps).toBe(4)
  })

  test('cuts a failed attempt out of a run with a respawn', async () => {
    const respawnUid = 'chugmaniaMinimapRespawn000'
    const track = customTrack(respawnUid)
    const along = (x: number) => ({ x: 1000 + x, y: 20, z: 1000 })
    const path = [
      ...Array.from({ length: 151 }, (_, i) => along(i)),
      ...Array.from({ length: 146 }, (_, i) => along(105 + i)),
    ]
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${respawnUid}.Map.Gbx`]:
        () => new Response(ghostFile(respawnUid, path, [10000, 29600])),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
      lengthM: 250,
    })
  })

  test('cuts a respawn that only moves the car a short way back', async () => {
    const shortUid = 'chugmaniaMinimapShortJump0'
    const track = customTrack(shortUid)
    const along = (x: number) => ({ x: 1000 + x, y: 20, z: 1000 })
    const path = [
      ...Array.from({ length: 151 }, (_, i) => along(i)),
      ...Array.from({ length: 116 }, (_, i) => along(135 + i)),
    ]
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${shortUid}.Map.Gbx`]:
        () => new Response(ghostFile(shortUid, path, [10000, 26600])),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
      lengthM: 250,
    })
  })

  test('prefers a lap without respawns', async () => {
    const cleanUid = 'chugmaniaMinimapCleanLap00'
    const track = customTrack(cleanUid)
    const path = figureEight(3).map((point, i) =>
      i >= 330 && i < 335 ? { ...point, x: point.x + 500 } : point
    )
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${cleanUid}.Map.Gbx`]:
        () =>
          new Response(
            ghostFile(
              cleanUid,
              path,
              [10000, 20000, 30000, 40000, 50000, 60000]
            )
          ),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
    })
    expect(storedTrack(track.id)?.totalLaps).toBe(3)
  })

  test('finds laps when a checkpoint is crossed in the air', async () => {
    const airUid = 'chugmaniaMinimapAirborne00'
    const track = customTrack(airUid)
    const path = figureEight(2).map((point, i) =>
      i >= 295 && i <= 305 ? { ...point, y: point.y + 15 } : point
    )
    serve({
      [`https://tmturbo-prod-pc-maps.s3.eu-west-1.amazonaws.com/${airUid}.Map.Gbx`]:
        () =>
          new Response(ghostFile(airUid, path, [10000, 20000, 30000, 40000])),
    })

    expect(await MinimapManager.generate(track.id)).toMatchObject({
      status: 'ready',
    })
    expect(storedTrack(track.id)?.totalLaps).toBe(2)
  })

  test('skips tracks without a map to read', async () => {
    const track = TrackSource.create({
      name: '902',
      game: 'turbo',
      level: 'custom',
    })
    const fetchSpy = serve({})

    expect(await MinimapManager.generate(track.id)).toBeUndefined()
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe('track sector records', () => {
  type Split = [
    type: 'checkpoint' | 'lap' | 'respawn' | 'finish',
    lapIndex: number,
    durationMs: number,
  ]

  const admin = createUser('sector-admin', 'admin')
  const fast = createUser('sector-fast')
  const steady = createUser('sector-steady')
  const [track] = createTracks()

  function recordRun(session: string, players: Split[][]) {
    const gameId = crypto.randomUUID()
    const capture = WebhookSource.createCapture({
      gameId,
      session,
      totalPlayers: players.length,
      sourceGame: 'turbo',
      pluginName: 'TM Webhooks',
      pluginVersion: '1.0.0',
    })
    const base = {
      schemaVersion: '1.0.0',
      occurredAt: new Date(0).toISOString(),
      game: { gameId, totalPlayers: players.length },
      source: {
        pluginName: 'TM Webhooks',
        pluginVersion: '1.0.0',
        game: 'turbo',
      },
    }
    const events = [
      {
        ...base,
        type: 'start',
        durationMs: 0,
        players: players.map((_, playerIndex) => ({ playerIndex, name: 'P' })),
        map: { checkpointsPerLap: 1 },
        mode: null,
      },
      ...players.flatMap((splits, playerIndex) =>
        splits.map(([type, checkpointLapIndex, durationMs]) => ({
          ...base,
          type,
          durationMs,
          player: { playerIndex, name: 'P' },
          checkpoint: { checkpointIndex: 0, checkpointLapIndex, lapNumber: 1 },
        }))
      ),
    ]
    events.forEach((event, sequence) =>
      WebhookSource.createEvent({
        eventId: crypto.randomUUID(),
        capture: capture.id,
        sequence,
        type: event.type,
        occurredAt: new Date(0),
        rawPayload: JSON.stringify({
          ...event,
          sequence,
          eventId: crypto.randomUUID(),
        }),
      })
    )
    return capture.id
  }

  test('shows the fastest time and driver for each sector', async () => {
    const socket = await login(admin)
    const session = (await createSession(socket, [])).id
    TimeEntrySource.create({
      user: steady.id,
      track: track.id,
      session,
      duration: 23000,
      webhookCapture: recordRun(session, [
        [
          ['checkpoint', 1, 5000],
          ['lap', 0, 12000],
          ['checkpoint', 1, 16000],
          ['respawn', 1, 17000],
          ['finish', 2, 23000],
        ],
      ]),
    })
    MatchSource.create({
      user1: steady.id,
      user2: fast.id,
      track: track.id,
      session,
      status: 'completed',
      webhookCapture: recordRun(session, [
        [
          ['checkpoint', 1, 6000],
          ['finish', 2, 14000],
        ],
        [
          ['checkpoint', 1, 4500],
          ['finish', 2, 9000],
        ],
      ]),
    })

    const response = await WebhookManager.onGetTrackSectors(socket, {
      type: 'TrackSectorsRequest',
      track: track.id,
    })

    assertResponse(response)
    expect(response.sectors).toEqual([
      { sector: 0, durationMs: 4000, user: steady.id },
      { sector: 1, durationMs: 4500, user: fast.id },
    ])
    expect(response.bestLap).toEqual({ durationMs: 9000, user: fast.id })
  })

  test('only counts laps where every checkpoint was recorded', async () => {
    const socket = await login(admin)
    const session = (await createSession(socket, [])).id
    const [lapTrack] = createTracks()
    const run = (user: string, splits: Split[]) =>
      TimeEntrySource.create({
        user,
        track: lapTrack.id,
        session,
        duration: splits.at(-1)?.[2] ?? 0,
        webhookCapture: recordRun(session, [splits]),
      })
    run(steady.id, [
      ['checkpoint', 1, 5000],
      ['lap', 0, 12000],
      ['checkpoint', 1, 16000],
      ['finish', 2, 23000],
    ])
    run(fast.id, [
      ['checkpoint', 1, 3000],
      ['lap', 0, 11500],
      ['finish', 2, 18000],
    ])

    const response = await WebhookManager.onGetTrackSectors(socket, {
      type: 'TrackSectorsRequest',
      track: lapTrack.id,
    })

    assertResponse(response)
    expect(response.bestLap).toEqual({ durationMs: 11000, user: steady.id })
  })

  test('colours each entry best sector from any lap F1 style', async () => {
    const socket = await login(admin)
    const session = (await createSession(socket, [])).id
    const [sectorTrack] = createTracks()
    const rival = createUser('sector-rival')
    const driver = createUser('sector-driver')
    const run = (
      user: string,
      splits: Split[],
      status: 'completed' | 'in_progress' = 'completed'
    ) => {
      const id = crypto.randomUUID()
      TimeEntrySource.create({
        id,
        user,
        track: sectorTrack.id,
        session,
        status,
        duration: splits.at(-1)?.[2] ?? 0,
        webhookCapture: recordRun(session, [splits]),
      })
      return { id }
    }
    const rivalEntry = run(rival.id, [
      ['checkpoint', 1, 3000],
      ['lap', 0, 8000],
      ['checkpoint', 1, 12500],
      ['finish', 2, 17000],
    ])
    const slowStart = run(driver.id, [
      ['checkpoint', 1, 4000],
      ['finish', 2, 8000],
    ])
    const slowEnd = run(driver.id, [
      ['checkpoint', 1, 3500],
      ['finish', 2, 8000],
    ])
    const live = run(driver.id, [['checkpoint', 1, 2500]], 'in_progress')
    const started = run(driver.id, [], 'in_progress')
    const manual = { id: crypto.randomUUID() }
    TimeEntrySource.create({
      id: manual.id,
      user: driver.id,
      track: sectorTrack.id,
      session,
      duration: 7000,
    })

    const response = await WebhookManager.onGetSectorTimes(socket, {
      type: 'SectorTimesRequest',
    })

    assertResponse(response)
    const sectors = (entry: { id: string }) =>
      response.entries.find(e => e.entry === entry.id)?.sectors
    expect(sectors(rivalEntry)).toEqual([
      { durationMs: 3000, lap: 1, kind: 'global' },
      { durationMs: 4500, lap: 2, kind: 'personal' },
    ])
    expect(sectors(slowStart)).toEqual([
      { durationMs: 4000, lap: 1, kind: 'slower' },
      { durationMs: 4000, lap: 1, kind: 'global' },
    ])
    expect(sectors(slowEnd)).toEqual([
      { durationMs: 3500, lap: 1, kind: 'personal' },
      { durationMs: 4500, lap: 1, kind: 'slower' },
    ])
    expect(sectors(live)).toEqual([
      { durationMs: 2500, lap: 1, kind: 'global' },
      null,
    ])
    expect(sectors(started)).toEqual([null, null])
    expect(sectors(manual)).toBeUndefined()
  })
})
