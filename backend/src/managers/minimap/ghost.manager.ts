import type { TrackRow } from '@common/models/track'
import { tryCatchAsync } from '@common/utils/try-catch'
import { z } from 'zod'
import { readGhost, type Ghost } from './gbx'
import { MinimapError, NetworkError } from './minimap.error'

export type { Ghost, GhostSample } from './gbx'

type Candidate = { url: string; uid: string }

type Source = {
  ghosts: () => Iterable<Candidate> | AsyncIterable<Candidate>
}

const TIMEOUT_MS = 15_000
const MAX_FILE_BYTES = 8_000_000
const DOWNLOAD_DELAY_MS = 1_000
const TURBOLADDER_PAGES = [1, 2, 3]
const TURBOLADDER_PER_PAGE = 8
const NEXT_LEADERBOARD_SIZE = 10
const TURBO_REPLAY =
  /^https:\/\/mp\d+-(pc|ps4|xb1)\.turbo\.trackmania\.com(:443)?\/data\/official_replays\/[\w./-]+$/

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

const turboPage = z.object({
  mapuid: z.string(),
  lb: z.array(z.unknown()).catch([]),
})
const ghostRow = z.object({
  cheated: z.unknown().optional(),
  ghost: z.string().regex(TURBO_REPLAY),
})
const topRow = z.object({ url: z.string() })
const replayRow = z.object({
  HasFile: z.unknown(),
  ReplayId: z.coerce.number().positive(),
})
const leaderboardPage = z.object({ tops: z.array(z.unknown()) })
const replayPage = z.object({ Results: z.array(z.unknown()) })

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
        const parsed = turboPage.safeParse(body).data
        if (!parsed) throw new MinimapError('Turboladder returned no map')
        if (track.uid && parsed.mapuid !== track.uid)
          throw new MinimapError('Turboladder map does not match the track')
        const ghosts = parsed.lb.flatMap(row =>
          ghostRow.validate(row) && !row.cheated
            ? [{ url: row.ghost, uid: parsed.mapuid }]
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
      for (const top of leaderboardPage.safeParse(leaderboard.data).data
        ?.tops ?? []) {
        if (!topRow.validate(top)) continue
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
        for (const raw of replayPage.safeParse(replays.data).data?.Results ??
          []) {
          const replay = replayRow.safeParse(raw).data
          if (replay?.HasFile)
            yield {
              url: `https://trackmania.exchange/recordgbx/${replay.ReplayId}`,
              uid,
            }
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

export default class GhostManager {
  static hasSource(track: TrackRow): boolean {
    return ghostSource(track) !== undefined
  }

  static async first<T extends object>(
    track: TrackRow,
    use: (ghost: Ghost) => T
  ): Promise<T & { sourceUrl: string }> {
    const source = ghostSource(track)
    if (!source) throw new MinimapError('No source for this track')
    let reason = 'No recorded run found'
    let first = true
    for await (const { url, uid } of source.ghosts()) {
      if (!first) await Bun.sleep(DOWNLOAD_DELAY_MS)
      first = false
      const { data, error } = await tryCatchAsync(
        download(url).then(bytes => {
          const ghost = readGhost(bytes, uid)
          if (!ghost) throw new MinimapError('No ghost for this map')
          return { ...use(ghost), sourceUrl: url }
        })
      )
      if (error === null) return data
      if (error instanceof NetworkError) throw error
      reason = error.message
    }
    throw new MinimapError(reason)
  }
}
