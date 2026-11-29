import TrackImportManager from '../../backend/src/managers/track-import.manager'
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
