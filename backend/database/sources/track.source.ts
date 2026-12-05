import {
  sanitizeTrackName,
  trackFields,
  type Game,
  type TrackRow,
} from '@common/models/track'
import { tryCatchAsync } from '@common/utils/try-catch'
import { pickFields } from '@common/utils/utils'
import { and, asc, eq, isNull, ne } from 'drizzle-orm'
import db from '../database'
import { timeEntries, tracks } from '../schema'

function withSanitizedName<T extends { name?: string }>(track: T): T {
  return track.name === undefined
    ? track
    : { ...track, name: sanitizeTrackName(track.name) }
}

const columns = pickFields(tracks, trackFields)

export default class TrackSource {
  static readonly table = tracks

  static async import(data: (typeof TrackSource.table.$inferInsert)[]) {
    const rows = data.map(withSanitizedName)
    const tasks = rows.map(d =>
      db
        .insert(TrackSource.table)
        .values(rows)
        .onConflictDoUpdate({ target: TrackSource.table.id, set: d })
        .returning(columns)
    )

    return (await Promise.all(tasks)).flat()
  }

  static async getTrackIdsWithLapTimes(
    offset = 0,
    limit = 100
  ): Promise<string[]> {
    const { data, error } = await tryCatchAsync(
      db
        .select({ id: tracks.id })
        .from(tracks)
        .innerJoin(
          timeEntries,
          and(
            eq(tracks.id, timeEntries.track),
            eq(timeEntries.status, 'completed')
          )
        )
        .groupBy(tracks.id)
        .orderBy(asc(tracks.name))
        .offset(offset)
        .limit(limit)
    )

    if (error) throw error
    return data.map(d => d.id)
  }

  static async getAll(): Promise<TrackRow[]> {
    return await db.select(columns).from(tracks).orderBy(asc(tracks.name))
  }
  static getActiveById(id: string): TrackRow | undefined {
    return db
      .select(columns)
      .from(tracks)
      .where(and(eq(tracks.id, id), isNull(tracks.deletedAt)))
      .get()
  }
  static findByUid(game: Game, uid: string, includeDeleted = false) {
    return db
      .select(columns)
      .from(tracks)
      .where(
        and(
          eq(tracks.game, game),
          eq(tracks.uid, uid),
          includeDeleted ? undefined : isNull(tracks.deletedAt)
        )
      )
      .get()
  }
  static findUnlinkedByName(game: Game, name: string) {
    return db
      .select(columns)
      .from(tracks)
      .where(
        and(
          eq(tracks.game, game),
          eq(tracks.name, sanitizeTrackName(name)),
          ne(tracks.level, 'custom'),
          isNull(tracks.uid)
        )
      )
      .orderBy(asc(tracks.deletedAt))
      .get()
  }
  static create(track: typeof tracks.$inferInsert) {
    return db
      .insert(tracks)
      .values(withSanitizedName(track))
      .returning(columns)
      .get()
  }
  static update(id: string, updates: Partial<typeof tracks.$inferInsert>) {
    return db
      .update(tracks)
      .set(withSanitizedName(updates))
      .where(eq(tracks.id, id))
      .returning(columns)
      .get()
  }
}
