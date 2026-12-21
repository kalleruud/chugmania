import loc from '@common/locale/locales'
import type { EventReq, EventRes } from '@common/models/socket.io'
import {
  isDeleteTrackRequest,
  isEditTrackRequest,
  MAX_TRACK_NICKNAME_LENGTH,
  type CreateTrack,
  type Track,
  type TrackRow,
} from '@common/models/track'
import type { TrackLevel } from '../../database/schema'
import MinimapSource from '../../database/sources/minimap.source'
import TrackSource from '../../database/sources/track.source'
import { broadcast, type TypedSocket } from '../server'
import { fetchNextMapId } from '../utils/trackmania-io'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'

const CAMPAIGN_LEVELS: TrackLevel[] = ['white', 'green', 'blue', 'red', 'black']
const TRACKS_PER_LEVEL = 40

export default class TrackManager {
  static readonly table = TrackSource.table

  static import = TrackSource.import
  static getTrackIdsWithLapTimes = TrackSource.getTrackIdsWithLapTimes

  static async getAllTracks(): Promise<Track[]> {
    const data = await TrackSource.getAll()

    if (data.length === 0) {
      console.debug(
        new Date().toISOString(),
        loc.no.error.messages.not_in_db(loc.no.tracks.title)
      )
      return []
    }

    return TrackManager.withMetadata(data)
  }

  static withMetadata(rows: TrackRow[]): Track[] {
    const ready = MinimapSource.getReady()
    return rows.map(row => ({
      ...row,
      metadata: row.deletedAt ? null : (ready.get(row.id) ?? null),
    }))
  }

  static campaignLevel(number: number): TrackLevel {
    return (
      CAMPAIGN_LEVELS[Math.floor((number - 1) / TRACKS_PER_LEVEL)] ?? 'custom'
    )
  }

  static async resolveNextMapId(track: TrackRow) {
    if (track.game !== 'next' || !track.uid) return
    const mapId = await fetchNextMapId(track.uid)
    if (!mapId) return
    TrackSource.update(track.id, { mapId })
    broadcast('all_tracks', await TrackManager.getAllTracks())
  }

  static restoreOrCreate(metadata: CreateTrack): TrackRow {
    const deleted = metadata.uid
      ? TrackSource.findByUid(metadata.game, metadata.uid, true)
      : undefined
    const unlinked =
      deleted ??
      (metadata.level === 'custom'
        ? undefined
        : TrackSource.findUnlinkedByName(metadata.game, metadata.name))
    if (!unlinked) return TrackSource.create(metadata)
    const known = Object.fromEntries(
      Object.entries(metadata).filter(([, value]) => value !== null)
    )
    const newAuthor = !!metadata.author && metadata.author !== unlinked.author
    if (newAuthor) known.authorId = metadata.authorId ?? null
    return TrackSource.update(unlinked.id, { ...known, deletedAt: null })
  }

  static fillEmpty(
    track: TrackRow,
    values: Partial<CreateTrack>
  ): TrackRow | undefined {
    const empty = Object.fromEntries(
      Object.entries(values).filter(
        ([key, value]) =>
          value !== null && track[key as keyof TrackRow] === null
      )
    )
    if (Object.keys(empty).length === 0) return undefined
    return TrackSource.update(track.id, empty)
  }

  static async onEditTrack(
    socket: TypedSocket,
    request: EventReq<'edit_track'>
  ): Promise<EventRes<'edit_track'>> {
    if (!isEditTrackRequest(request))
      throw new Error(loc.no.error.messages.invalid_request('EditTrackRequest'))

    await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    const nickname = request.nickname?.trim() || null
    if (nickname && nickname.length > MAX_TRACK_NICKNAME_LENGTH)
      throw new Error(loc.no.tracks.nickname.tooLong(MAX_TRACK_NICKNAME_LENGTH))
    if (!TrackSource.getActiveById(request.id))
      throw new Error(loc.no.error.messages.not_in_db(request.id))

    const [track] = TrackManager.withMetadata([
      TrackSource.update(request.id, { nickname }),
    ])
    broadcast('all_tracks', await TrackManager.getAllTracks())
    return { success: true, track }
  }

  static async onDeleteTrack(
    socket: TypedSocket,
    request: EventReq<'delete_track'>
  ): Promise<EventRes<'delete_track'>> {
    if (!isDeleteTrackRequest(request))
      throw new Error(
        loc.no.error.messages.invalid_request('DeleteTrackRequest')
      )

    const actor = await AuthManager.checkAuth(socket, ['admin', 'moderator'])

    if (!TrackSource.getActiveById(request.id))
      throw new Error(loc.no.error.messages.not_in_db(request.id))

    TrackSource.update(request.id, { deletedAt: new Date() })
    console.debug(
      new Date().toISOString(),
      socket.id,
      `${actor.id} deleted track ${request.id}`
    )
    await AchievementManager.publish()
    broadcast('all_tracks', await TrackManager.getAllTracks())
    return { success: true }
  }
}
