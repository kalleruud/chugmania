import type { CreateTrack } from '@common/models/track'
import TrackSource from '../../backend/database/sources/track.source'
import MinimapManager from '../../backend/src/managers/minimap/minimap.manager'
import TrackImportManager from '../../backend/src/managers/track-import.manager'
import TrackManager from '../../backend/src/managers/track.manager'
import { createUser, login } from '../utils'

export const EXTERNAL_TIMEOUT_MS = 30_000

export function trackImporter(name: string) {
  const moderator = createUser(name, 'moderator')
  return async (url: string) =>
    TrackImportManager.onImportTrack(await login({ email: moderator.email }), {
      type: 'ImportTrackRequest',
      url,
    })
}

export async function generateMinimap(track: CreateTrack & { uid: string }) {
  const existing = TrackSource.findByUid(track.game, track.uid)
  const id = (existing ?? TrackSource.create(track)).id
  const minimap = await MinimapManager.generate(id)
  const tracks = await TrackManager.getAllTracks()
  const route = tracks.find(t => t.id === id)?.metadata?.route ?? []
  return {
    minimap,
    route,
    sectors: route.filter(p => p.kind !== 'point').length - 1,
  }
}
