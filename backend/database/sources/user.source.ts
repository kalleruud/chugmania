import type { User } from '@common/models/user'
import { and, eq, isNull } from 'drizzle-orm'
import db from '../database'
import { users } from '../schema'

export default class UserSource {
  static findAdminId() {
    return db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, 'admin'))
      .limit(1)
  }

  static getActiveUsers() {
    return db.select().from(users).where(isNull(users.deletedAt))
  }
  static create(user: typeof users.$inferInsert) {
    return db.insert(users).values(user).returning()
  }
  static update(id: string, changes: Partial<typeof users.$inferInsert>) {
    return db.update(users).set(changes).where(eq(users.id, id)).returning()
  }
  static softDelete(id: string) {
    db.update(users)
      .set({ deletedAt: new Date() })
      .where(eq(users.id, id))
      .run()
  }
  static findByEmail(email: string) {
    return db.query.users.findFirst({ where: eq(users.email, email) })
  }
  static findById(id: string) {
    return db.query.users.findFirst({ where: eq(users.id, id) })
  }

  static getActiveById(id: string): User | undefined {
    return db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .get()
  }
}
