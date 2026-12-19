import { and, asc, eq, isNull } from 'drizzle-orm'
import db from '../database'
import { matches, timeEntries, webhookCaptures, webhookEvents } from '../schema'

export type WebhookCapture = typeof webhookCaptures.$inferSelect

export type TrackRun = { capture: string; users: (string | null)[] }

export type Run = TrackRun & {
  track: string | null
  entry: string | null
  completed: boolean
}

export default class WebhookSource {
  static getTrackRuns(track: string): TrackRun[] {
    const laps = db
      .select({ capture: timeEntries.webhookCapture, user: timeEntries.user })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.track, track),
          eq(timeEntries.status, 'completed'),
          isNull(timeEntries.deletedAt)
        )
      )
      .all()
    const duels = db
      .select({
        capture: matches.webhookCapture,
        user1: matches.user1,
        user2: matches.user2,
      })
      .from(matches)
      .where(
        and(
          eq(matches.track, track),
          eq(matches.status, 'completed'),
          isNull(matches.deletedAt)
        )
      )
      .all()
    return [
      ...laps.flatMap(({ capture, user }) =>
        capture ? [{ capture, users: [user] }] : []
      ),
      ...duels.flatMap(({ capture, user1, user2 }) =>
        capture ? [{ capture, users: [user1, user2] }] : []
      ),
    ]
  }

  static getRuns(): Run[] {
    const laps = db
      .select({
        entry: timeEntries.id,
        capture: timeEntries.webhookCapture,
        user: timeEntries.user,
        track: timeEntries.track,
        status: timeEntries.status,
      })
      .from(timeEntries)
      .where(isNull(timeEntries.deletedAt))
      .all()
    const duels = db
      .select({
        capture: matches.webhookCapture,
        user1: matches.user1,
        user2: matches.user2,
        track: matches.track,
      })
      .from(matches)
      .where(and(eq(matches.status, 'completed'), isNull(matches.deletedAt)))
      .all()
    return [
      ...laps.flatMap(({ entry, capture, user, track, status }) =>
        capture
          ? [
              {
                capture,
                users: [user],
                track,
                entry,
                completed: status === 'completed',
              },
            ]
          : []
      ),
      ...duels.flatMap(({ capture, user1, user2, track }) =>
        capture
          ? [
              {
                capture,
                users: [user1, user2],
                track,
                entry: null,
                completed: true,
              },
            ]
          : []
      ),
    ]
  }

  static findCapture(gameId: string) {
    return db
      .select()
      .from(webhookCaptures)
      .where(eq(webhookCaptures.gameId, gameId))
      .get()
  }
  static createCapture(capture: typeof webhookCaptures.$inferInsert) {
    return db.insert(webhookCaptures).values(capture).returning().get()
  }
  static markEnded(capture: string, endedAt: Date): void {
    db.update(webhookCaptures)
      .set({ endedAt })
      .where(eq(webhookCaptures.id, capture))
      .run()
  }
  static getEvents(capture: string) {
    return db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.capture, capture))
      .orderBy(asc(webhookEvents.sequence))
      .all()
  }
  static findEvent(eventId: string) {
    return db
      .select()
      .from(webhookEvents)
      .where(eq(webhookEvents.eventId, eventId))
      .get()
  }
  static hasSequence(capture: string, sequence: number): boolean {
    return !!db
      .select({ id: webhookEvents.id })
      .from(webhookEvents)
      .where(
        and(
          eq(webhookEvents.capture, capture),
          eq(webhookEvents.sequence, sequence)
        )
      )
      .get()
  }
  static createEvent(event: typeof webhookEvents.$inferInsert): void {
    db.insert(webhookEvents).values(event).run()
  }
}
