import type { TrackRow } from '@common/models/track'
import { tryCatchAsync } from '@common/utils/try-catch'
import MinimapSource, {
  type MinimapAttempt,
  type TrackMetadataRow,
} from '../../../database/sources/minimap.source'
import TrackSource from '../../../database/sources/track.source'
import { broadcast } from '../../server'
import TrackManager from '../track.manager'
import GhostManager from './ghost.manager'
import { MinimapError } from './minimap.error'
import RouteManager from './route.manager'

const ROUTE_VERSION = 1

function isDue(
  track: TrackRow,
  attempt: MinimapAttempt | undefined,
  retryFailed: boolean
): boolean {
  if (track.deletedAt || !GhostManager.hasSource(track)) return false
  if (!attempt || attempt.routeVersion !== ROUTE_VERSION) return true
  if (attempt.status === 'ready' && !attempt.hasRoute) return true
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

  static async generate(id: string): Promise<TrackMetadataRow | undefined> {
    const track = TrackSource.getActiveById(id)
    if (!track || !GhostManager.hasSource(track)) return undefined

    const { data, error } = await tryCatchAsync(
      GhostManager.first(track, ghost =>
        RouteManager.build(ghost, track.totalLaps)
      )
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
