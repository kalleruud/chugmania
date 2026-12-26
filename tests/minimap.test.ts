import { trackLinks } from '@common/models/track'
import { beforeAll, expect, test } from 'bun:test'
import { lzo1xCompress } from 'lzo1x'
import assert from 'node:assert/strict'
import { deflateSync } from 'node:zlib'
import AdminManager from '../backend/src/managers/admin.manager'
import { json, serve, type Routes } from './downloads'
import { latest, startMinimaps } from './setup'
import * as api from './utils'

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

function nextRecording(path: GhostPoint[], version: 10 | 11) {
  const vehicle = u32(0, 0, 1, 0x0a018000, 0, 0, 0, 0, 0, 0)
  const states = path.map(({ x, y, z }) => {
    const state = Buffer.alloc(59)
    state.writeFloatLE(x, 47)
    state.writeFloatLE(y, 51)
    state.writeFloatLE(z, 55)
    return state
  })
  const header = Buffer.concat([vehicle, Buffer.of(1), u32(0, 0, 0, 0, 0)])
  if (version === 10)
    return Buffer.concat([
      header,
      ...states.flatMap((state, i) => [
        Buffer.of(1),
        u32(i * 100, state.length),
        state,
      ]),
      Buffer.of(0, 0, 0),
    ])
  const columns = Array.from({ length: 59 }, (_, column) =>
    Buffer.from(
      states.map((state, i) => state[column] - (i ? states[i - 1][column] : 0))
    )
  )
  return Buffer.concat([
    header,
    u32(path.length, 59, ...path.map((_, i) => (i ? 100 : 0))),
    ...columns,
  ])
}

function turboRecording(path: GhostPoint[]) {
  const states = Buffer.concat(path.map(packedPosition))
  return Buffer.concat([
    u32(0x0a02b000, 0, 0, 100, 13, states.length),
    states,
    u32(path.length, 0, 17, path.length, ...path.map((_, i) => (i ? 100 : 0))),
  ])
}

function ghostFile(
  uid: string,
  path: GhostPoint[],
  checkpoints: number[],
  version: 1 | 10 | 11 = 1
) {
  const recording =
    version === 1 ? turboRecording(path) : nextRecording(path, version)
  const chunk = version === 1 ? [0x0303f006] : [0x0911f000, 0x0911f000]
  const compressed = deflateSync(recording)
  const body = Buffer.concat([
    // Leading zeros make the LZO stream open with a short literal run.
    Buffer.alloc(version === 1 ? 0 : 16),
    Buffer.from(uid),
    u32(...chunk, version, recording.length, compressed.length),
    compressed,
    skippableChunk(0x03092005, u32(checkpoints.at(-1) ?? 0)),
    skippableChunk(0x03092008, u32(0)),
    skippableChunk(
      0x0309200b,
      u32(checkpoints.length, ...checkpoints.flatMap(time => [time, 0]))
    ),
  ])
  const lzo = lzo1xCompress(body)
  return Buffer.concat([
    Buffer.from('GBX'),
    Buffer.from([6, 0]),
    Buffer.from('BUCR'),
    u32(0x03043000, 0, 1, 0, body.length, lzo.length),
    lzo,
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

const uid = 'chugmaniaMinimapTrack00000'

beforeAll(startMinimaps)
async function loadGhost(uid: string, respond: Routes[string]) {
  const links = trackLinks({
    uid,
    platform: 'pc',
    game: 'turbo',
    exchangeId: null,
  })
  assert(links)
  serve({ [links.download]: respond })
  const [track] = await api.createTracks(1, { uid })
  return api.waitForMinimap(track.id)
}

test('recognizes an airborne checkpoint and picks a lap without respawns', async () => {
  const path = figureEight(3)
  for (const point of path.slice(295, 306)) point.y += 15
  for (const point of path.slice(330, 335)) point.x += 500
  const data = ghostFile(uid, path, [10000, 20000, 30000, 40000, 50000, 60000])
  const { track: row, minimap } = await loadGhost(uid, () => new Response(data))
  expect(row).toMatchObject({
    totalLaps: 3,
    isLaps: true,
    metadata: { raceTimeMs: 60000 },
  })
  assert(row.metadata)
  const { route, lengthM } = row.metadata
  expect(route.find(p => p.kind === 'checkpoint')?.y).toBeLessThan(20)
  expect(route.filter(p => p.kind !== 'point').map(p => p.kind)).toEqual([
    'start',
    'checkpoint',
    'lap',
  ])
  expect(Math.round(route.reduce((sum, p) => sum + p.distanceM, 0))).toBe(
    lengthM
  )
  await api.importRows('trackMetadata', [{ ...minimap, lengthM: 4321 }])
  const imported = latest('all_tracks').find(t => t.id === row.id)
  expect(imported?.metadata).toEqual({ ...row.metadata, lengthM: 4321 })
}, 15000)

test.each([1, 3])(
  'rechecks the route when lap count changes to %i mid-download',
  async totalLaps => {
    const map = uid + 'changed' + totalLaps.toString()
    const data = ghostFile(map, figureEight(2), [10000, 20000, 30000, 40000])
    const routesAtDownload: boolean[] = []
    const { track, minimap } = await loadGhost(map, async () => {
      const current = latest('all_tracks').find(t => t.uid === map)
      assert(current)
      routesAtDownload.push(!!current.metadata)
      if (routesAtDownload.length === 1)
        await api.importRows('tracks', [{ id: current.id, totalLaps }])
      return new Response(data)
    })
    expect(routesAtDownload).toEqual([false, false])
    expect(track.totalLaps).toBe(totalLaps)
    if (totalLaps === 1)
      expect(track.metadata?.route.at(-1)?.kind).toBe('finish')
    else
      expect(minimap.failureReason).toBe(
        'Checkpoints do not match the lap count'
      )
  },
  15000
)

test('cuts short respawns and rejects discontinuous recordings', async () => {
  const along = (start: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      x: 1000 + start + i,
      y: 20,
      z: 1000,
    }))
  for (const [offset, version] of [
    [105, 1],
    [135, 10],
    [600, 11],
  ] satisfies [number, 1 | 10 | 11][]) {
    const id = `${uid}${offset}`
    const path = [
      ...along(0, 151),
      ...along(offset, Math.max(100, 251 - offset)),
    ]
    const data = ghostFile(id, path, [10000, 100 * (path.length - 1)], version)
    const { minimap, track: result } = await loadGhost(
      id,
      () => new Response(data)
    )
    const label = `respawn at ${offset} m`
    if (offset === 600)
      expect(minimap, label).toMatchObject({
        status: 'unavailable',
        failureReason: 'Recording jumps between positions',
      })
    else expect(result.metadata?.lengthM, label).toBe(250)
  }
}, 15000)

test('purging a campaign track leaves the Next minimap from Exchange intact', async () => {
  const ghost =
    'https://mp1-pc.turbo.trackmania.com/data/official_replays/map.Gbx'
  const replay = 'https://trackmania.exchange/recordgbx/42'
  const uid = 'chugmaniaReplayTrack000000'
  const path = figureEight(1)
  const times = [10000, 20000]
  const damaged = ghostFile(uid + 'next', path, times, 11)
  damaged[damaged.length - 1] = 255
  serve({
    'https://api.turboladder.futurecat.pt/': json({
      mapuid: uid,
      lb: [{ cheated: true, ghost: ghost + 'bad' }, { ghost }],
    }),
    'https://trackmania.io/api/leaderboard/': json({
      tops: [{ url: '/corrupt' }],
    }),
    'https://trackmania.io/corrupt': () => new Response(damaged),
    'https://trackmania.exchange/api/replays': json({
      Results: [{ HasFile: true, ReplayId: 42 }],
    }),
    [ghost]: () => new Response(ghostFile(uid, path, times)),
    [replay]: () => new Response(ghostFile(uid + 'next', path, times, 11)),
  })
  const [campaign] = await api.createTracks(1, {
    game: 'turbo',
    name: '090',
    level: 'blue',
    uid,
  })
  const [next] = await api.createTracks(1, {
    game: 'next',
    name: 'Race',
    exchangeId: 123,
    uid: uid + 'next',
  })
  expect((await api.waitForMinimap(campaign.id)).minimap.sourceUrl).toBe(ghost)
  const result = await api.waitForMinimap(next.id)
  expect(result.minimap.sourceUrl).toBe(replay)
  expect(result.track.metadata?.raceTimeMs).toBe(20000)

  const admin = await api.adminSocket()
  const id = campaign.id
  await api.deleteTrack(admin, id)
  await api.mutateBin(admin, 'delete', 'tracks', id)
  const remaining = await AdminManager.onExportCsv(admin, {
    table: 'trackMetadata',
  })
  api.assertResponse(remaining)
  expect(remaining.csv).not.toContain(id)
  expect(remaining.csv).toContain(next.id)
}, 15000)
