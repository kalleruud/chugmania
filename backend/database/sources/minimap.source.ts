import type { RoutePoint, TrackMetadata } from '@common/models/minimap'
import { and, asc, eq, getTableName, isNull, sql } from 'drizzle-orm'
import db, { database } from '../database'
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

type ReadyMinimaps = ReadonlyMap<string, TrackMetadata>

// Triggers catch every write, including cascades. They are temporary, so each
// start recreates them after migrations, which may drop triggers on a rebuilt
// table. A random version cannot repeat after a rollback.
database.run(
  'CREATE TEMP TABLE IF NOT EXISTS minimap_version AS SELECT random() AS version'
)
for (const table of [trackMetadata, trackRoutePoints].map(getTableName))
  for (const change of ['INSERT', 'UPDATE', 'DELETE'])
    database.run(
      `CREATE TEMP TRIGGER IF NOT EXISTS ${table}_${change}
      AFTER ${change} ON main.${table}
      BEGIN UPDATE minimap_version SET version = random(); END`
    )

export default class MinimapSource {
  private static cached?: { version: string; ready: ReadyMinimaps }

  // data_version changes when another connection writes to the database.
  private static getVersion(): string {
    const [{ version }] = db.all<{ version: string }>(
      sql`select version || ':' || data_version as version from minimap_version, pragma_data_version`
    )
    return version
  }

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

  static getReady(): ReadyMinimaps {
    const version = MinimapSource.getVersion()
    if (MinimapSource.cached?.version !== version)
      MinimapSource.cached = { version, ready: MinimapSource.loadReady() }
    return MinimapSource.cached.ready
  }

  private static loadReady(): ReadyMinimaps {
    const ready = db
      .select()
      .from(trackMetadata)
      .where(eq(trackMetadata.status, 'ready'))
      .all()
    const points = db
      .select()
      .from(trackRoutePoints)
      .orderBy(asc(trackRoutePoints.track), asc(trackRoutePoints.seq))
      .all()
    const routes = new Map<string, RoutePoint[]>()
    for (const { track, x, y, z, distanceM, kind } of points) {
      const route = routes.get(track) ?? []
      route.push({ x, y, z, distanceM, kind })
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
