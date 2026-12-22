import {
  sanitizeTrackName,
  type Game,
  type TrackRow,
} from '@common/models/track'
import { and, asc, eq, isNull, ne } from 'drizzle-orm'
import db from '../database'
import { tracks } from '../schema'

function withSanitizedName<T extends { name?: string }>(track: T): T {
  return track.name === undefined
    ? track
    : { ...track, name: sanitizeTrackName(track.name) }
}

export default class TrackSource {
  static readonly table = tracks

  static async getAll(): Promise<TrackRow[]> {
    return await db.select().from(tracks).orderBy(asc(tracks.name))
  }

  static getActiveIds(): Set<string> {
    const rows = db
      .select({ id: tracks.id })
      .from(tracks)
      .where(isNull(tracks.deletedAt))
      .all()
    return new Set(rows.map(row => row.id))
  }

  static getActiveById(id: string): TrackRow | undefined {
    return db
      .select()
      .from(tracks)
      .where(and(eq(tracks.id, id), isNull(tracks.deletedAt)))
      .get()
  }
  static findById(id: string, includeDeleted = false): TrackRow | undefined {
    return db
      .select()
      .from(tracks)
      .where(
        and(
          eq(tracks.id, id),
          includeDeleted ? undefined : isNull(tracks.deletedAt)
        )
      )
      .get()
  }
  static findByUid(game: Game, uid: string, includeDeleted = false) {
    return db
      .select()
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
      .select()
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
    return db.insert(tracks).values(withSanitizedName(track)).returning().get()
  }
  static update(id: string, updates: Partial<typeof tracks.$inferInsert>) {
    return db
      .update(tracks)
      .set(withSanitizedName(updates))
      .where(eq(tracks.id, id))
      .returning()
      .get()
  }
}
