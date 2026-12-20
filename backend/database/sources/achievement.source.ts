import type { Session } from '@common/models/session'
import { getUserFullName, type User } from '@common/models/user'
import { eq, isNull } from 'drizzle-orm'
import db from '../database'
import { sessions, users } from '../schema'

export default class AchievementSource {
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
}
