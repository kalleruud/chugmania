import type {
  AchievementType,
  UserAchievement,
} from '@common/models/achievement'
import type { Session } from '@common/models/session'
import { getUserFullName, type User } from '@common/models/user'
import { eq, inArray, isNull } from 'drizzle-orm'
import db from '../database'
import { sessions, userAchievements, users } from '../schema'

export default class AchievementSource {
  static getAll(): UserAchievement[] {
    return db.select().from(userAchievements).all()
  }

  static getActiveUserIds(): User['id'][] {
    return db
      .select({ id: users.id })
      .from(users)
      .where(isNull(users.deletedAt))
      .all()
      .map(user => user.id)
  }

  static getUserName(id: User['id']): string {
    const user = db
      .select({ firstName: users.firstName, lastName: users.lastName })
      .from(users)
      .where(eq(users.id, id))
      .get()
    return user ? getUserFullName(user) : ''
  }

  static getSessions(): Pick<Session, 'id' | 'name' | 'date'>[] {
    return db
      .select({ id: sessions.id, name: sessions.name, date: sessions.date })
      .from(sessions)
      .where(isNull(sessions.deletedAt))
      .all()
  }

  static grant(
    rows: { user: User['id']; achievement: AchievementType }[]
  ): UserAchievement[] {
    if (rows.length === 0) return []
    const earnedAt = new Date()
    return db
      .insert(userAchievements)
      .values(rows.map(row => ({ ...row, earnedAt })))
      .onConflictDoNothing()
      .returning()
      .all()
  }

  static revoke(ids: UserAchievement['id'][]): void {
    if (ids.length === 0) return
    db.delete(userAchievements).where(inArray(userAchievements.id, ids)).run()
  }
}
