import type { tracks } from '../../backend/database/schema'
import { isRecord } from '../utils/utils'
import type { TrackMetadata } from './minimap'

export type Game = 'next' | 'turbo'
export type Platform = 'pc' | 'ps4' | 'xb1'
export const trackFields = [
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'level',
  'mapType',
  'game',
  'platform',
  'uid',
  'mapId',
  'exchangeId',
  'name',
  'nickname',
  'author',
  'authorId',
  'environment',
  'authorMedalMs',
  'goldMedalMs',
  'silverMedalMs',
  'bronzeMedalMs',
  'isLaps',
  'totalLaps',
  'checkpointsPerLap',
] satisfies (keyof typeof tracks.$inferSelect)[]

export type TrackRow = Pick<
  typeof tracks.$inferSelect,
  (typeof trackFields)[number]
>
export type Track = TrackRow & { metadata: TrackMetadata | null }
export type CreateTrack = typeof tracks.$inferInsert

export const MAX_TRACK_NICKNAME_LENGTH = 40

export function getTrackName(track: Pick<Track, 'name' | 'nickname'>): string {
  return track.nickname ?? track.name
}

export type EditTrackRequest = {
  type: 'EditTrackRequest'
  id: Track['id']
  nickname: string | null
}

export function isEditTrackRequest(data: unknown): data is EditTrackRequest {
  return (
    isRecord(data) &&
    data.type === 'EditTrackRequest' &&
    typeof data.id === 'string' &&
    (data.nickname === null || typeof data.nickname === 'string')
  )
}

export type DeleteTrackRequest = {
  type: 'DeleteTrackRequest'
  id: Track['id']
}

export function isDeleteTrackRequest(
  data: unknown
): data is DeleteTrackRequest {
  return (
    isRecord(data) &&
    data.type === 'DeleteTrackRequest' &&
    typeof data.id === 'string'
  )
}

export type ImportTrackRequest = {
  type: 'ImportTrackRequest'
  url: string
}

export function isImportTrackRequest(
  data: unknown
): data is ImportTrackRequest {
  return (
    isRecord(data) &&
    data.type === 'ImportTrackRequest' &&
    typeof data.url === 'string'
  )
}

export function trackImageUrl(
  track: Pick<Track, 'game' | 'platform' | 'uid' | 'mapId'>
): string | undefined {
  if (track.game === 'turbo' && track.uid)
    return `https://tmturbo-prod-${track.platform ?? 'pc'}-maps.s3.eu-west-1.amazonaws.com/${track.uid}.jpg`
  if (track.game === 'next' && track.mapId)
    return `https://core.trackmania.nadeo.live/maps/${track.mapId}/thumbnail.jpg`
  return undefined
}

export function trackAuthorUrl(
  track: Pick<Track, 'game' | 'platform' | 'authorId'>
): string | undefined {
  if (!track.authorId) return undefined
  const id = encodeURIComponent(track.authorId)
  if (track.game === 'turbo')
    return `https://players.turbo.trackmania.com/${track.platform ?? 'pc'}/profile/${id}`
  return `https://trackmania.exchange/usershow/${id}`
}

export type TrackLinks = {
  page: string
  viewer: string
  download: string
}

type TrackLinkFields = Pick<Track, 'game' | 'platform' | 'uid' | 'exchangeId'>

export function trackLinks(track: TrackLinkFields): TrackLinks | undefined {
  if (track.game === 'turbo' && track.uid) {
    const platform = track.platform ?? 'pc'
    const uid = encodeURIComponent(track.uid)
    const viewer = new URLSearchParams({
      mapuid: track.uid,
      platform: platform.toUpperCase(),
    })
    return {
      page: `https://players.turbo.trackmania.com/${platform}/maps/${uid}`,
      viewer: `https://3d.gbx.tools/view/map?${viewer}`,
      download: `https://tmturbo-prod-${platform}-maps.s3.eu-west-1.amazonaws.com/${uid}.Map.Gbx`,
    }
  }
  if (track.game === 'next' && track.exchangeId)
    return {
      page: `https://trackmania.exchange/mapshow/${track.exchangeId}`,
      viewer: `https://3d.gbx.tools/view/map?mx=TM2020&id=${track.exchangeId}`,
      download: `https://trackmania.exchange/mapgbx/${track.exchangeId}`,
    }
  return undefined
}

export function sanitizeTrackName(name: string): string {
  return /^\d{1,2}$/.test(name) ? name.padStart(3, '0') : name
}

export type TrackLevel = 'white' | 'green' | 'blue' | 'red' | 'black' | 'custom'
