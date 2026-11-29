import loc from '@common/locale/locales'
import type { EventReq, EventRes } from '@common/models/socket.io'
import {
  getTrackName,
  isImportTrackRequest,
  sanitizeTrackName,
  type CreateTrack,
  type Platform,
  type Track,
} from '@common/models/track'
import { tryCatchAsync } from '@common/utils/try-catch'
import { isRecord } from '@common/utils/utils'
import type { TrackLevel } from '../../database/schema'
import TrackSource from '../../database/sources/track.source'
import { broadcast, type TypedSocket } from '../server'
import AuthManager from './auth.manager'
import TrackManager from './track.manager'

type TrackMetadata = Omit<
  CreateTrack,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
> & { uid: string }

type TrackLinkFetcher = {
  hosts: string[]
  fetch: (url: URL) => Promise<TrackMetadata>
}

const TIMEOUT_MS = 10_000

async function request(
  url: string,
  init?: RequestInit
): Promise<Response | undefined> {
  const { data: response, error } = await tryCatchAsync(
    fetch(url, {
      ...init,
      headers: { 'User-Agent': 'chugmania' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  )
  if (error) throw new Error(loc.no.tracks.import.fetchFailed)
  const isRedirect = response.status >= 300 && response.status < 400
  if (response.status === 404 || isRedirect) return undefined
  if (!response.ok) throw new Error(loc.no.tracks.import.fetchFailed)
  return response
}

async function requestJson(url: string): Promise<unknown> {
  const response = await request(url)
  if (!response) return undefined
  const { data, error } = await tryCatchAsync<unknown>(response.json())
  if (error) throw new Error(loc.no.tracks.import.fetchFailed)
  return data
}

function stripFormatting(name: string): string {
  return name
    .replaceAll(/\$[lh]\[[^\]]*\]/gi, '')
    .replaceAll(/\$([0-9a-f]{1,3}|[^$0-9a-f]|\$)/gi, match =>
      match === '$$' ? '$' : ''
    )
    .trim()
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : null
}

function notFound(): Error {
  return new Error(loc.no.tracks.import.notFound)
}

function unsupported(): Error {
  return new Error(loc.no.tracks.import.unsupportedLink)
}

const FIELDS = [
  'MapUid',
  'OnlineMapId',
  'Name',
  'Authors',
  'Uploader.Name',
  'Uploader.UserId',
  'MapType',
  'Laps',
  'Medals.Author',
  'Medals.Gold',
  'Medals.Silver',
  'Medals.Bronze',
].join(',')

type Author = Pick<TrackMetadata, 'author' | 'authorUrl'>

function exchangeAuthor(user: unknown): Author | undefined {
  if (!isRecord(user)) return undefined
  const author = str(user.Name)
  if (!author) return undefined
  const id = num(user.UserId)
  return {
    author,
    authorUrl: id ? `https://trackmania.exchange/usershow/${id}` : null,
  }
}

function mapAuthor(map: Record<string, unknown>): Author {
  const authors: unknown[] = Array.isArray(map.Authors) ? map.Authors : []
  const [first] = authors
  return (
    exchangeAuthor(isRecord(first) ? first.User : undefined) ??
    exchangeAuthor(map.Uploader) ?? { author: null, authorUrl: null }
  )
}

function toMetadata(map: unknown): TrackMetadata | undefined {
  if (!isRecord(map)) return undefined
  const uid = str(map.MapUid)
  const name = str(map.Name)
  if (!uid || !name) return undefined
  const medals = isRecord(map.Medals) ? map.Medals : {}
  const laps = num(map.Laps)
  const mapType = str(map.MapType)
  return {
    game: 'next',
    platform: 'pc',
    level: 'custom',
    environment: 'Stadium',
    uid,
    mapId: str(map.OnlineMapId),
    name: stripFormatting(name),
    ...mapAuthor(map),
    mapType: mapType && `TrackMania\\${mapType}`,
    authorMedalMs: num(medals.Author),
    goldMedalMs: num(medals.Gold),
    silverMedalMs: num(medals.Silver),
    bronzeMedalMs: num(medals.Bronze),
    isLaps: laps === null ? null : laps > 1,
    totalLaps: laps !== null && laps > 1 ? laps : null,
  }
}

async function fetchExchangeMap(
  key: 'id' | 'uid',
  value: string
): Promise<TrackMetadata | undefined> {
  const params = new URLSearchParams({
    [key]: value,
    count: '1',
    fields: FIELDS,
  })
  const body = await requestJson(
    `https://trackmania.exchange/api/maps?${params}`
  )
  const results: unknown[] =
    isRecord(body) && Array.isArray(body.Results) ? body.Results : []
  return toMetadata(results[0])
}

const exchange: TrackLinkFetcher = {
  hosts: ['trackmania.exchange'],
  async fetch(url) {
    const id = /^\/(?:mapshow|maps)\/(\d+)(?:\/|$)/.exec(url.pathname)?.[1]
    if (!id) throw unsupported()
    const map = await fetchExchangeMap('id', id)
    if (!map) throw notFound()
    return map
  },
}

async function fetchTrackmaniaIoMap(
  uid: string
): Promise<TrackMetadata | undefined> {
  const { data: map } = await tryCatchAsync(
    requestJson(`https://trackmania.io/api/map/${encodeURIComponent(uid)}`)
  )
  if (!isRecord(map)) return undefined
  const name = str(map.name)
  if (!name || str(map.mapUid) !== uid) return undefined
  const author = isRecord(map.authorplayer) ? str(map.authorplayer.name) : null
  return {
    game: 'next',
    platform: 'pc',
    level: 'custom',
    environment: str(map.collectionName) ?? 'Stadium',
    uid,
    mapId: str(map.mapId),
    name: stripFormatting(name),
    author,
    mapType: str(map.mapType),
    authorMedalMs: num(map.authorScore),
    goldMedalMs: num(map.goldScore),
    silverMedalMs: num(map.silverScore),
    bronzeMedalMs: num(map.bronzeScore),
  }
}

const trackmania: TrackLinkFetcher = {
  hosts: ['trackmania.com'],
  async fetch(url) {
    const uid = /^\/tracks\/([\w-]+)\/?$/.exec(url.pathname)?.[1]
    if (!uid) throw unsupported()
    const exchange = await tryCatchAsync(fetchExchangeMap('uid', uid))
    const map = exchange.data ?? (await fetchTrackmaniaIoMap(uid))
    if (map) return map
    throw exchange.error ?? notFound()
  },
}

const CAMPAIGN_LEVELS: TrackLevel[] = ['white', 'green', 'blue', 'red', 'black']
const TRACKS_PER_LEVEL = 40
const ENVIRONMENTS = ['Canyon', 'Valley', 'Lagoon', 'Stadium']
const PLATFORMS: Platform[] = ['pc', 'ps4', 'xb1']

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decode(text: string): string {
  return text.replaceAll(/&(#x?[\da-f]+|\w+);/gi, (match, entity: string) => {
    if (entity.startsWith('#x'))
      return String.fromCodePoint(Number.parseInt(entity.slice(2), 16))
    if (entity.startsWith('#'))
      return String.fromCodePoint(Number.parseInt(entity.slice(1), 10))
    return ENTITIES[entity.toLowerCase()] ?? match
  })
}

function meta(html: string, property: string): string | undefined {
  const pattern = new RegExp(
    `<meta\\s+property="${property}"\\s+content="([^"]*)"`,
    'i'
  )
  const content = pattern.exec(html)?.[1]
  return content === undefined ? undefined : decode(content)
}

function detail(html: string, label: string): string | undefined {
  const pattern = new RegExp(`${label}(?:&nbsp;|\\s)*<strong>([^<]*)</strong>`)
  return pattern.exec(html)?.[1]?.trim()
}

function medalMs(html: string, medal: string): number | null {
  const pattern = new RegExp(
    `alt="${medal}_medal_icon"\\s*/?>\\s*<strong>([\\d:.]+)</strong>`
  )
  const time = pattern.exec(html)?.[1]
  if (!time) return null
  const seconds = time
    .split(':')
    .reduce((total, part) => total * 60 + Number(part), 0)
  return Number.isFinite(seconds) ? Math.round(seconds * 1000) : null
}

function campaignLevel(number: number): TrackLevel {
  return (
    CAMPAIGN_LEVELS[Math.floor((number - 1) / TRACKS_PER_LEVEL)] ?? 'custom'
  )
}

function parseTurboMap(
  html: string,
  uid: string,
  platform: Platform
): TrackMetadata | undefined {
  const title = /Track #(\d+) by (.+)$/.exec(meta(html, 'og:title') ?? '')
  if (!title) return undefined
  const profile = /<small>by\s*<a href="(\/\w+\/profile\/[^"]+)"/.exec(html)
  const number = Number(title[1])
  const description = meta(html, 'og:description') ?? ''
  const environment = ENVIRONMENTS.find(env =>
    description.includes(`${env} track`)
  )
  const isCampaign = detail(html, 'Style') === 'Campaign'
  return {
    game: 'turbo',
    platform,
    level: isCampaign ? campaignLevel(number) : 'custom',
    uid,
    name: sanitizeTrackName(String(number)),
    author: title[2].trim(),
    authorUrl: profile
      ? `https://players.turbo.trackmania.com${profile[1]}`
      : null,
    environment: environment ?? null,
    authorMedalMs: medalMs(html, 'author'),
    goldMedalMs: medalMs(html, 'gold'),
    silverMedalMs: medalMs(html, 'silver'),
    bronzeMedalMs: medalMs(html, 'bronze'),
    isLaps: detail(html, 'Duration') === 'Multi-lap',
  }
}

const turbo: TrackLinkFetcher = {
  hosts: ['players.turbo.trackmania.com'],
  async fetch(url) {
    const match = /^\/(\w+)\/maps\/([\w-]+)\/?$/.exec(url.pathname)
    const platform = PLATFORMS.find(p => p === match?.[1])
    const uid = match?.[2]
    if (!platform || !uid) throw unsupported()
    const response = await request(
      `https://players.turbo.trackmania.com/${platform}/maps/${uid}`,
      { redirect: 'manual' }
    )
    if (!response) throw notFound()
    const { data: html, error } = await tryCatchAsync(response.text())
    if (error) throw new Error(loc.no.tracks.import.fetchFailed)
    const map = parseTurboMap(html, uid, platform)
    if (!map) throw notFound()
    return map
  },
}

const fetchers = [turbo, trackmania, exchange]

function fetchTrackFromLink(link: string): Promise<TrackMetadata> {
  const url = URL.parse(link.trim())
  if (url?.protocol !== 'https:' && url?.protocol !== 'http:')
    throw unsupported()
  const host = url.hostname.toLowerCase().replace(/^www\./, '')
  const fetcher = fetchers.find(f => f.hosts.includes(host))
  if (!fetcher) throw unsupported()
  return fetcher.fetch(url)
}

export default class TrackImportManager {
  private static saveImported(metadata: TrackMetadata): {
    track: Track
    created: boolean
  } {
    const existing = TrackSource.findByUidIncludingDeleted(
      metadata.game,
      metadata.uid
    )
    if (existing?.deletedAt)
      return {
        track: TrackSource.update(existing.id, {
          ...metadata,
          deletedAt: null,
        }),
        created: true,
      }
    if (existing) {
      const sameAuthor =
        existing.author === null || existing.author === metadata.author
      const track = TrackManager.fillEmpty(existing, {
        ...metadata,
        authorUrl: sameAuthor ? metadata.authorUrl : null,
      })
      if (!track)
        throw new Error(
          loc.no.tracks.import.alreadyExists(getTrackName(existing))
        )
      return { track, created: false }
    }

    const unlinked =
      metadata.level === 'custom'
        ? undefined
        : TrackSource.findUnlinkedByName(metadata.game, metadata.name)
    if (unlinked)
      return { track: TrackSource.update(unlinked.id, metadata), created: true }

    return { track: TrackSource.create(metadata), created: true }
  }

  static async onImportTrack(
    socket: TypedSocket,
    request: EventReq<'import_track'>
  ): Promise<EventRes<'import_track'>> {
    if (!isImportTrackRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('ImportTrackRequest')
      )

    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    const metadata = await fetchTrackFromLink(request.url)
    const { track, created } = TrackImportManager.saveImported(metadata)

    console.debug(
      new Date().toISOString(),
      socket.id,
      created ? 'Imported track' : 'Filled empty track values',
      track.name,
      request.url
    )

    broadcast('all_tracks', await TrackManager.getAllTracks())
    return { success: true, track, created }
  }
}
