import {
  routePointFields,
  type RoutePoint,
  type TrackMetadata,
} from '@common/models/minimap'
import { pickFields } from '@common/utils/utils'
import { and, asc, eq, isNull } from 'drizzle-orm'
import db from '../database'
import { trackMetadata, trackRoutePoints, tracks } from '../schema'
import TransactionSource from './transaction.source'

export type TrackMetadataRow = typeof trackMetadata.$inferSelect
export type MinimapAttempt = Pick<
  TrackMetadataRow,
  'track' | 'status' | 'routeVersion'
> & { hasRoute: boolean }
type SaveMetadata = Omit<
  typeof trackMetadata.$inferInsert,
  'id' | 'createdAt' | 'updatedAt' | 'deletedAt'
>

export default class MinimapSource {
  static getAttempts(): MinimapAttempt[] {
    const routed = new Set(
      db
        .selectDistinct({ track: trackRoutePoints.track })
        .from(trackRoutePoints)
        .all()
        .map(row => row.track)
    )
    return db
      .select({
        track: trackMetadata.track,
        status: trackMetadata.status,
        routeVersion: trackMetadata.routeVersion,
      })
      .from(trackMetadata)
      .all()
      .map(attempt => ({ ...attempt, hasRoute: routed.has(attempt.track) }))
  }

  static getReady(): Map<string, TrackMetadata> {
    const ready = db
      .select()
      .from(trackMetadata)
      .where(eq(trackMetadata.status, 'ready'))
      .all()
    const points = db
      .select({
        track: trackRoutePoints.track,
        ...pickFields(trackRoutePoints, routePointFields),
      })
      .from(trackRoutePoints)
      .orderBy(asc(trackRoutePoints.track), asc(trackRoutePoints.seq))
      .all()
    const routes = new Map<string, RoutePoint[]>()
    for (const { track, ...point } of points) {
      const route = routes.get(track) ?? []
      route.push(point)
      routes.set(track, route)
    }
    return new Map(
      ready
        .filter(row => routes.has(row.track))
        .map(row => [
          row.track,
          {
            lengthM: row.lengthM ?? 0,
            topSpeedKmh: row.topSpeedKmh ?? 0,
            raceTimeMs: row.raceTimeMs,
            respawns: row.respawns,
            route: routes.get(row.track) ?? [],
          },
        ])
    )
  }

  static save(
    metadata: SaveMetadata,
    route: RoutePoint[],
    lapCount: number | null
  ): TrackMetadataRow {
    return TransactionSource.run(() => {
      const saved = db
        .insert(trackMetadata)
        .values(metadata)
        .onConflictDoUpdate({
          target: trackMetadata.track,
          set: { ...metadata, updatedAt: new Date() },
        })
        .returning()
        .get()
      db.delete(trackRoutePoints)
        .where(eq(trackRoutePoints.track, metadata.track))
        .run()
      if (route.length > 0)
        db.insert(trackRoutePoints)
          .values(
            route.map((point, seq) => ({
              ...point,
              track: metadata.track,
              seq,
            }))
          )
          .run()
      if (lapCount)
        db.update(tracks)
          .set({ totalLaps: lapCount, isLaps: true })
          .where(and(eq(tracks.id, metadata.track), isNull(tracks.totalLaps)))
          .run()
      return saved
    })
  }
}
