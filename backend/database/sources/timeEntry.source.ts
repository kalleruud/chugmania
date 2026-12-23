import type { Session } from '@common/models/session'
import type { CreateTimeEntry, TimeEntry } from '@common/models/timeEntry'
import type { User } from '@common/models/user'
import {
  and,
  asc,
  countDistinct,
  eq,
  getTableColumns,
  gt,
  isNull,
  sql,
} from 'drizzle-orm'
import db from '../database'
import { timeEntries, users } from '../schema'

export default class TimeEntrySource {
  static readonly table = timeEntries
  static async import(data: (typeof TimeEntrySource.table.$inferInsert)[]) {
    const tasks = data.map(d =>
      db
        .insert(TimeEntrySource.table)
        .values(data)
        .onConflictDoUpdate({ target: TimeEntrySource.table.id, set: d })
        .returning()
    )

    return (await Promise.all(tasks)).flat()
  }

  // Returns all latest lap times for each user after a session.
  static getAllLatestAfterSession(sessionId: Session['id']): TimeEntry[] {
    const latestDatePerUser = db
      .select({
        user: timeEntries.user,
        maxDate: sql<Date>`max(${timeEntries.createdAt})`.as('maxDate'),
      })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.session, sessionId),
          isNull(timeEntries.deletedAt),
          eq(timeEntries.status, 'completed')
        )
      )
      .groupBy(timeEntries.user)
      .as('latest_date')

    const latestBestPerUser = db
      .select({
        user: timeEntries.user,
        createdAt: timeEntries.createdAt,
        minDuration: sql<number>`min(${timeEntries.duration})`.as(
          'minDuration'
        ),
      })
      .from(timeEntries)
      .innerJoin(
        latestDatePerUser,
        and(
          eq(timeEntries.user, latestDatePerUser.user),
          eq(timeEntries.createdAt, latestDatePerUser.maxDate)
        )
      )
      .where(
        and(
          eq(timeEntries.session, sessionId),
          isNull(timeEntries.deletedAt),
          eq(timeEntries.status, 'completed')
        )
      )
      .groupBy(timeEntries.user, timeEntries.createdAt)
      .as('latest_best')

    return db
      .select({ ...getTableColumns(timeEntries) })
      .from(timeEntries)
      .innerJoin(
        latestBestPerUser,
        and(
          eq(timeEntries.user, latestBestPerUser.user),
          eq(timeEntries.createdAt, latestBestPerUser.createdAt),
          eq(timeEntries.duration, latestBestPerUser.minDuration)
        )
      )
      .where(
        and(
          eq(timeEntries.session, sessionId),
          isNull(timeEntries.deletedAt),
          eq(timeEntries.status, 'completed')
        )
      )
      .all()
  }

  static getAllBySession(session: string): TimeEntry[] {
    return db
      .select()
      .from(timeEntries)
      .where(
        and(eq(timeEntries.session, session), isNull(timeEntries.deletedAt))
      )
      .all()
  }

  static findById(id: string): TimeEntry | undefined {
    return db.select().from(timeEntries).where(eq(timeEntries.id, id)).get()
  }

  static create(entry: CreateTimeEntry): void {
    db.insert(timeEntries).values(entry).run()
  }

  static update(id: string, updates: Partial<CreateTimeEntry>): void {
    db.update(timeEntries).set(updates).where(eq(timeEntries.id, id)).run()
  }
  static deleteTimeEntriesForUser(userId: User['id']): void {
    const deletedAt = new Date()
    db.update(timeEntries)
      .set({ deletedAt })
      .where(eq(timeEntries.user, userId))
      .run()
  }

  static async getAll(): Promise<TimeEntry[]> {
    return await db
      .select()
      .from(timeEntries)
      .where(isNull(timeEntries.deletedAt))
      .orderBy(
        asc(
          sql`CASE WHEN ${timeEntries.duration} IS NULL OR ${timeEntries.duration} = 0 THEN 1 ELSE 0 END`
        ),
        asc(timeEntries.duration),
        asc(timeEntries.createdAt)
      )
  }
  static findTrackRecord(
    trackId: string
  ): { duration: number; user: User } | undefined {
    const record = db
      .select({ duration: timeEntries.duration, user: users })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.user, users.id))
      .where(TimeEntrySource.completedOnTrack(trackId))
      .orderBy(asc(timeEntries.duration), asc(timeEntries.createdAt))
      .limit(1)
      .get()
    if (!record?.duration) return undefined
    return { duration: record.duration, user: record.user }
  }

  static findMedianDuration(trackId: string): number | null {
    const durations = db
      .select({ duration: timeEntries.duration })
      .from(timeEntries)
      .innerJoin(users, eq(timeEntries.user, users.id))
      .where(TimeEntrySource.completedOnTrack(trackId))
      .orderBy(asc(timeEntries.duration))
      .all()
      .flatMap(({ duration }) => duration ?? [])
    if (!durations.length) return null
    const middle = (durations.length - 1) / 2
    return (durations[Math.floor(middle)] + durations[Math.ceil(middle)]) / 2
  }

  static countTrackDrivers(trackId: string): number {
    return (
      db
        .select({ count: countDistinct(timeEntries.user) })
        .from(timeEntries)
        .innerJoin(users, eq(timeEntries.user, users.id))
        .where(TimeEntrySource.completedOnTrack(trackId))
        .get()?.count ?? 0
    )
  }

  private static completedOnTrack(trackId: string) {
    return and(
      eq(timeEntries.track, trackId),
      eq(timeEntries.status, 'completed'),
      gt(timeEntries.duration, 0),
      isNull(timeEntries.deletedAt),
      isNull(users.deletedAt)
    )
  }

  static findByCapture(capture: string) {
    return db
      .select()
      .from(timeEntries)
      .where(eq(timeEntries.webhookCapture, capture))
      .get()
  }
}
