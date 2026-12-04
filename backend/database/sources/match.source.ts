import type { CreateMatch, Match } from '@common/models/match'
import { matchFields } from '@common/models/match'
import { pickFields } from '@common/utils/utils'
import { and, desc, eq, isNull, notExists, sql } from 'drizzle-orm'
import db from '../database'
import { matches, sessions, tournamentMatches } from '../schema'

const columns = pickFields(matches, matchFields)

export default class MatchSource {
  static async getAll(): Promise<Match[]> {
    return await db
      .select(columns)
      .from(matches)
      .leftJoin(sessions, eq(matches.session, sessions.id))
      .where(isNull(matches.deletedAt))
      .orderBy(desc(sql`COALESCE(${sessions.date}, ${matches.createdAt})`))
  }
  static getAllBySession(sessionId: string): Match[] {
    return db
      .select(columns)
      .from(matches)
      .where(and(eq(matches.session, sessionId), isNull(matches.deletedAt)))
      .orderBy(desc(matches.createdAt))
      .all()
  }
  static getStandaloneBySession(session: string): Match[] {
    return db
      .select(columns)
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
    return db.select(columns).from(matches).where(eq(matches.id, id)).get()
  }
  static create(entry: CreateMatch): void {
    db.insert(matches).values(entry).run()
  }
  static update(id: string, updates: Partial<CreateMatch>): void {
    db.update(matches).set(updates).where(eq(matches.id, id)).run()
  }
  static findByCapture(capture: string) {
    return db
      .select(columns)
      .from(matches)
      .where(eq(matches.webhookCapture, capture))
      .get()
  }
}
