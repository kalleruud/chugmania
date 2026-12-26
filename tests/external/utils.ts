import type { CreateTrack } from '@common/models/track'
import assert from 'node:assert/strict'
import TrackImportManager from '../../backend/src/managers/track-import.manager'
import { startMinimaps } from '../setup'
import { assertResponse, createTracks, loginAs, waitForMinimap } from '../utils'

export const EXTERNAL_TIMEOUT_MS = 30_000

export async function importTrack(url: string) {
  const moderator = await loginAs(Bun.randomUUIDv7(), 'moderator')
  const response = await TrackImportManager.onImportTrack(moderator, {
    type: 'ImportTrackRequest',
    url,
  })
  assertResponse(response)
  return response.track
}

export async function generateMinimap(fields: CreateTrack & { uid: string }) {
  await startMinimaps()
  const [{ id }] = await createTracks(1, fields)
  const { minimap, track } = await waitForMinimap(
    id,
    EXTERNAL_TIMEOUT_MS - 2000
  )
  const { status, failureReason, sourceUrl } = minimap
  assert(
    status === 'ready',
    typeof failureReason === 'string' ? failureReason : 'No minimap'
  )
  assert(track.metadata)
  return {
    sourceUrl,
    sectors: track.metadata.route.filter(p => p.kind !== 'point').length - 1,
  }
}
