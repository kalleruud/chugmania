import type { User } from '@common/models/user'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/sqlite-core'
import db from '../database'
import {
  matches,
  sessionDateVotes,
  sessionSignups,
  timeEntries,
  tournamentMatchSlots,
  tournamentPlayers,
  tournaments,
  users,
  webhookCaptures,
} from '../schema'

export type MergeConflict =
  'shared_match' | 'shared_tournament' | 'shared_tie_breaker'

export default class UserSource {
  static create(user: typeof users.$inferInsert) {
    return db.insert(users).values(user).returning().get()
  }

  static update(id: string, changes: Partial<typeof users.$inferInsert>) {
    return db
      .update(users)
      .set(changes)
      .where(eq(users.id, id))
      .returning()
      .get()
  }

  static getActiveById(id: string): User | undefined {
    return db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .get()
  }

  static getActiveIds(): User['id'][] {
    return db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .all()
      .map(user => user.id)
  }

  static findMergeConflict(
    source: string,
    target: string
  ): MergeConflict | undefined {
    const sharedMatch = db
      .select({ id: matches.id })
      .from(matches)
      .where(
        and(
          isNull(matches.deletedAt),
          or(
            and(eq(matches.user1, source), eq(matches.user2, target)),
            and(eq(matches.user1, target), eq(matches.user2, source))
          )
        )
      )
      .get()
    if (sharedMatch) return 'shared_match'

    const sourcePlayer = alias(tournamentPlayers, 'source_player')
    const sharedTournament = db
      .select({ id: tournamentPlayers.id })
      .from(tournamentPlayers)
      .innerJoin(
        sourcePlayer,
        eq(sourcePlayer.tournament, tournamentPlayers.tournament)
      )
      .where(
        and(eq(tournamentPlayers.user, target), eq(sourcePlayer.user, source))
      )
      .get()
    if (sharedTournament) return 'shared_tournament'

    const sourceEntry = alias(timeEntries, 'source_entry')
    const sharedTieBreaker = db
      .select({ id: timeEntries.id })
      .from(timeEntries)
      .innerJoin(
        sourceEntry,
        and(
          eq(sourceEntry.session, timeEntries.session),
          eq(sourceEntry.track, timeEntries.track),
          eq(sourceEntry.tieBreaker, true)
        )
      )
      .where(
        and(
          eq(timeEntries.user, target),
          eq(timeEntries.tieBreaker, true),
          eq(sourceEntry.user, source)
        )
      )
      .get()
    if (sharedTieBreaker) return 'shared_tie_breaker'
  }

  static merge(source: User, target: User): User {
    const now = new Date()

    const sourceSessions = db
      .select({ session: sessionSignups.session })
      .from(sessionSignups)
      .where(
        and(
          eq(sessionSignups.user, source.id),
          isNull(sessionSignups.deletedAt)
        )
      )
    db.update(sessionSignups)
      .set({ deletedAt: now })
      .where(
        and(
          eq(sessionSignups.user, target.id),
          isNull(sessionSignups.deletedAt),
          inArray(sessionSignups.session, sourceSessions)
        )
      )
      .run()
    db.update(sessionSignups)
      .set({ user: source.id })
      .where(eq(sessionSignups.user, target.id))
      .run()

    const sourceVotes = db
      .select({ session: sessionDateVotes.session })
      .from(sessionDateVotes)
      .where(eq(sessionDateVotes.user, source.id))
    db.delete(sessionDateVotes)
      .where(
        and(
          eq(sessionDateVotes.user, target.id),
          inArray(sessionDateVotes.session, sourceVotes)
        )
      )
      .run()
    db.update(sessionDateVotes)
      .set({ user: source.id })
      .where(eq(sessionDateVotes.user, target.id))
      .run()

    db.update(timeEntries)
      .set({ user: source.id })
      .where(eq(timeEntries.user, target.id))
      .run()
    db.update(matches)
      .set({ user1: source.id })
      .where(eq(matches.user1, target.id))
      .run()
    db.update(matches)
      .set({ user2: source.id })
      .where(eq(matches.user2, target.id))
      .run()
    db.update(matches)
      .set({ winner: source.id })
      .where(eq(matches.winner, target.id))
      .run()
    db.update(tournaments)
      .set({ owner: source.id })
      .where(eq(tournaments.owner, target.id))
      .run()
    db.update(tournamentPlayers)
      .set({ user: source.id })
      .where(eq(tournamentPlayers.user, target.id))
      .run()
    db.update(tournamentMatchSlots)
      .set({ overrideUser: source.id })
      .where(eq(tournamentMatchSlots.overrideUser, target.id))
      .run()
    db.update(tournamentMatchSlots)
      .set({ slotHolderId: source.id })
      .where(
        and(
          eq(tournamentMatchSlots.kind, 'player'),
          eq(tournamentMatchSlots.slotHolderId, target.id)
        )
      )
      .run()
    db.update(webhookCaptures)
      .set({ user: source.id })
      .where(eq(webhookCaptures.user, target.id))
      .run()

    db.update(users)
      .set({ shortName: source.shortName ? undefined : null, deletedAt: now })
      .where(eq(users.id, target.id))
      .run()

    return db
      .update(users)
      .set({
        lastName: source.lastName || target.lastName,
        shortName: source.shortName || target.shortName,
      })
      .where(eq(users.id, source.id))
      .returning()
      .get()
  }
}
