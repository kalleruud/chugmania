import type { CreateMatch, Match } from '@common/models/match'
import {
  and,
  asc,
  desc,
  eq,
  getTableColumns,
  isNull,
  notExists,
  sql,
} from 'drizzle-orm'
import db from '../database'
import { matches, sessions, tournamentMatches } from '../schema'

export default class MatchSource {
  static async getAll(): Promise<Match[]> {
    return await db
      .select({ ...getTableColumns(matches) })
      .from(matches)
      .leftJoin(sessions, eq(matches.session, sessions.id))
      .where(isNull(matches.deletedAt))
      .orderBy(desc(sql`COALESCE(${sessions.date}, ${matches.createdAt})`))
  }

  // Ratings depend on row order, so matches created together keep insertion order.
  static getAllCompleted(): Match[] {
    return db
      .select()
      .from(matches)
      .where(and(eq(matches.status, 'completed'), isNull(matches.deletedAt)))
      .orderBy(desc(matches.createdAt), asc(sql`${matches}.rowid`))
      .all()
  }

  static getStandaloneBySession(session: string): Match[] {
    return db
      .select()
      .from(matches)
      .where(
        and(
          eq(matches.session, session),
          isNull(matches.deletedAt),
          notExists(
            db
              .select()
              .from(tournamentMatches)
              .where(
                and(
                  eq(tournamentMatches.matchId, matches.id),
                  isNull(tournamentMatches.deletedAt)
                )
              )
          )
        )
      )
      .all()
  }

  static findById(id: string): Match | undefined {
    return db.select().from(matches).where(eq(matches.id, id)).get()
  }
  static create(entry: CreateMatch): void {
    db.insert(matches).values(entry).run()
  }
  static update(id: string, updates: Partial<CreateMatch>): void {
    db.update(matches).set(updates).where(eq(matches.id, id)).run()
  }
  static findByCapture(capture: string) {
    return db
      .select()
      .from(matches)
      .where(eq(matches.webhookCapture, capture))
      .get()
  }
}
