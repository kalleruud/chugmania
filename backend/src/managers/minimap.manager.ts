import type { TrackRow } from '@common/models/track'
import { tryCatchAsync } from '@common/utils/try-catch'
import { isRecord } from '@common/utils/utils'
import MinimapSource, {
  type MinimapAttempt,
  type TrackMetadataRow,
} from '../../database/sources/minimap.source'
import TrackSource from '../../database/sources/track.source'
import { broadcast } from '../server'
import { readGhost } from '../utils/gbx'
import { buildRoute, MinimapError, type Route } from '../utils/route'
import TrackManager from './track.manager'

type Candidate = { url: string; uid: string }

type Source = {
  ghosts: () => Iterable<Candidate> | AsyncIterable<Candidate>
}

type Minimap = Route & { sourceUrl: string }

const ROUTE_VERSION = 1
const TIMEOUT_MS = 15_000
const MAX_FILE_BYTES = 8_000_000
const DOWNLOAD_DELAY_MS = 1_000
const TURBOLADDER_PAGES = [1, 2, 3]
const TURBOLADDER_PER_PAGE = 8
const NEXT_LEADERBOARD_SIZE = 10
const TURBO_REPLAY =
  /^https:\/\/mp\d+-(pc|ps4|xb1)\.turbo\.trackmania\.com(:443)?\/data\/official_replays\/[\w./-]+$/

class NetworkError extends Error {}

async function request(url: string): Promise<Response> {
  const { data: response, error } = await tryCatchAsync(
    fetch(url, {
      headers: { 'User-Agent': 'chugmania' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  )
  if (error) throw new NetworkError(`Could not reach ${new URL(url).host}`)
  if (response.status === 404) throw new MinimapError(`Not found: ${url}`)
  if (!response.ok)
    throw new NetworkError(`${new URL(url).host} responded ${response.status}`)
  return response
}

async function json(url: string): Promise<unknown> {
  const response = await request(url)
  const { data, error } = await tryCatchAsync<unknown>(response.json())
  if (error) throw new NetworkError(`Invalid response from ${url}`)
  return data
}

async function download(url: string): Promise<Uint8Array> {
  const response = await request(url)
  const length = Number(response.headers.get('content-length') ?? 0)
  if (length > MAX_FILE_BYTES) throw new MinimapError('Ghost file is too large')
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (bytes.length > MAX_FILE_BYTES)
    throw new MinimapError('Ghost file is too large')
  return bytes
}

function list(value: unknown, key: string): unknown[] {
  return isRecord(value) && Array.isArray(value[key]) ? value[key] : []
}

function campaignNumber(track: TrackRow): number | undefined {
  if (track.game !== 'turbo' || track.level === 'custom') return undefined
  if (!/^\d{3}$/.test(track.name)) return undefined
  const number = Number(track.name)
  return number >= 1 && number <= 200 ? number : undefined
}

function turboladder(track: TrackRow, number: number): Source {
  return {
    async *ghosts() {
      for (const page of TURBOLADDER_PAGES) {
        const body = await json(
          `https://api.turboladder.futurecat.pt/api/map/${number}/top?page=${page}`
        )
        if (!isRecord(body) || typeof body.mapuid !== 'string')
          throw new MinimapError('Turboladder returned no map')
        if (track.uid && body.mapuid !== track.uid)
          throw new MinimapError('Turboladder map does not match the track')
        const uid = body.mapuid
        const ghosts = list(body, 'lb').flatMap(row =>
          isRecord(row) &&
          !row.cheated &&
          typeof row.ghost === 'string' &&
          TURBO_REPLAY.test(row.ghost)
            ? [{ url: row.ghost, uid }]
            : []
        )
        const step = Math.max(
          Math.floor(ghosts.length / TURBOLADDER_PER_PAGE),
          1
        )
        yield* ghosts.filter((_, i) => i % step === 0)
      }
    },
  }
}

function turboMap(track: TrackRow, uid: string): Source {
  const platform = track.platform ?? 'pc'
  return {
    *ghosts() {
      yield {
        url: `https://tmturbo-prod-${platform}-maps.s3.eu-west-1.amazonaws.com/${encodeURIComponent(uid)}.Map.Gbx`,
        uid,
      }
    },
  }
}

function nextRecords(track: TrackRow, uid: string): Source {
  return {
    async *ghosts() {
      const leaderboard = await tryCatchAsync(
        json(
          `https://trackmania.io/api/leaderboard/map/${encodeURIComponent(uid)}?length=${NEXT_LEADERBOARD_SIZE}&offset=0`
        )
      )
      for (const top of list(leaderboard.data, 'tops')) {
        if (!isRecord(top) || typeof top.url !== 'string') continue
        const url = new URL(top.url, 'https://trackmania.io')
        if (url.hostname === 'trackmania.io') yield { url: url.toString(), uid }
      }
      if (track.exchangeId) {
        const replays = await tryCatchAsync(
          json(
            `https://trackmania.exchange/api/replays?mapId=${track.exchangeId}`
          )
        )
        if (replays.error && !(replays.error instanceof MinimapError))
          throw replays.error
        for (const replay of list(replays.data, 'Results'))
          if (isRecord(replay) && replay.HasFile && Number(replay.ReplayId) > 0)
            yield {
              url: `https://trackmania.exchange/recordgbx/${Number(replay.ReplayId)}`,
              uid,
            }
      }
      if (leaderboard.error instanceof NetworkError) throw leaderboard.error
    },
  }
}

function ghostSource(track: TrackRow): Source | undefined {
  const number = campaignNumber(track)
  if (number) return turboladder(track, number)
  if (track.game === 'turbo' && track.uid) return turboMap(track, track.uid)
  if (track.game === 'next' && track.uid) return nextRecords(track, track.uid)
  return undefined
}

function isDue(
  track: TrackRow,
  attempt: MinimapAttempt | undefined,
  retryFailed: boolean
): boolean {
  if (track.deletedAt || !ghostSource(track)) return false
  if (!attempt || attempt.routeVersion !== ROUTE_VERSION) return true
  return retryFailed && attempt.status !== 'ready'
}

export default class MinimapManager {
  private static readonly queue = new Set<string>()
  private static started = false
  private static running = false

  static start() {
    MinimapManager.started = true
    MinimapManager.refresh(true)
  }

  static refresh(retryFailed = false) {
    const attempts = new Map(MinimapSource.getAttempts().map(a => [a.track, a]))
    void TrackSource.getAll().then(tracks => {
      for (const track of tracks)
        if (isDue(track, attempts.get(track.id), retryFailed))
          MinimapManager.queue.add(track.id)
      if (MinimapManager.started) void MinimapManager.process()
    })
  }

  private static async process() {
    if (MinimapManager.running) return
    MinimapManager.running = true
    for (const id of MinimapManager.queue) {
      MinimapManager.queue.delete(id)
      const { error } = await tryCatchAsync(MinimapManager.generate(id))
      if (error) console.warn(new Date().toISOString(), 'Minimap', id, error)
    }
    MinimapManager.running = false
  }

  private static async create(
    track: TrackRow,
    current: Source
  ): Promise<Minimap> {
    let reason = 'No recorded run found'
    let first = true
    for await (const { url, uid } of current.ghosts()) {
      if (!first) await Bun.sleep(DOWNLOAD_DELAY_MS)
      first = false
      const { data, error } = await tryCatchAsync(
        download(url).then(bytes => {
          const ghost = readGhost(bytes, uid)
          if (!ghost) throw new MinimapError('No ghost for this map')
          const route = buildRoute(ghost, { totalLaps: track.totalLaps })
          return { ...route, sourceUrl: url }
        })
      )
      if (error === null) return data
      if (error instanceof NetworkError) throw error
      reason = error.message
    }
    throw new MinimapError(reason)
  }

  static async generate(id: string): Promise<TrackMetadataRow | undefined> {
    const track = TrackSource.getActiveById(id)
    const current = track && ghostSource(track)
    if (!track || !current) return undefined

    const { data, error } = await tryCatchAsync(
      MinimapManager.create(track, current)
    )
    if (error && !(error instanceof MinimapError)) throw error
    const latest = TrackSource.getActiveById(id)
    if (latest?.totalLaps !== track.totalLaps) {
      MinimapManager.queue.add(id)
      return undefined
    }

    const metadata = MinimapSource.save(
      {
        track: track.id,
        status: data ? 'ready' : 'unavailable',
        failureReason: error?.message ?? null,
        sourceUrl: data?.sourceUrl ?? null,
        routeVersion: ROUTE_VERSION,
        raceTimeMs: data?.raceTimeMs ?? null,
        respawns: data?.respawns ?? null,
        lengthM: data?.lengthM ?? null,
        topSpeedKmh: data?.topSpeedKmh ?? null,
      },
      data?.points ?? [],
      data && data.laps > 1 && track.totalLaps === null ? data.laps : null
    )
    console.info(
      new Date().toISOString(),
      'Minimap',
      track.name,
      metadata.status,
      metadata.failureReason ?? metadata.sourceUrl
    )
    broadcast('all_tracks', await TrackManager.getAllTracks())
    return metadata
  }
}
