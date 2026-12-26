import loc from '@common/locale/locales'
import { isRegisterRequest } from '@common/models/auth'
import type { EventReq, EventRes } from '@common/models/socket.io'
import {
  isDeleteUserRequest,
  isEditUserRequest,
  isMergeUsersRequest,
  type LoginResponse,
  type User,
  type UserInfo,
} from '@common/models/user'
import { tryCatchAsync } from '@common/utils/try-catch'
import { eq, isNull } from 'drizzle-orm'
import db, { database } from '../../database/database'
import { users } from '../../database/schema'
import TransactionSource from '../../database/sources/transaction.source'
import UserSource from '../../database/sources/user.source'
import { broadcast, broadcastApiTokens, type TypedSocket } from '../server'
import AchievementManager from './achievement.manager'
import AuthManager from './auth.manager'
import ChugTimeManager from './chugtime.manager'
import RatingManager from './rating.manager'
import ResultManager from './result.manager'
import SessionManager from './session.manager'
import TimeEntryManager from './timeEntry.manager'
import TournamentManager from './tournament/tournament.manager'

export const DEV_ADMIN = {
  email: 'admin@chugmania.dev',
  password: 'chugmania',
}

export default class UserManager {
  static readonly table = users

  static async ensureDevAdmin(): Promise<void> {
    if (await UserManager.userExists(DEV_ADMIN.email)) return

    await db.insert(users).values({
      email: DEV_ADMIN.email,
      firstName: 'Dev',
      lastName: 'Admin',
      passwordHash: await AuthManager.hash(DEV_ADMIN.password),
      role: 'admin',
    })

    console.info(
      new Date().toISOString(),
      `Created development admin '${DEV_ADMIN.email}' with password '${DEV_ADMIN.password}'`
    )
  }

  static async getUser(email: string) {
    const { data: user, error } = await tryCatchAsync(
      db.query.users.findFirst({ where: eq(users.email, email) })
    )

    if (error) throw error
    if (!user) throw new Error(`Couldn't find user with email ${email}`)

    return user
  }

  static async getUserById(id: User['id']) {
    const user = await db.query.users.findFirst({ where: eq(users.id, id) })
    if (!user) throw new Error(loc.no.error.messages.not_in_db(id))
    return user
  }

  static async updateUser(
    id: User['id'],
    updates: Partial<typeof UserManager.table.$inferInsert>
  ): Promise<User> {
    const entries = Object.entries({
      ...updates,
      createdAt: updates.createdAt ? new Date(updates.createdAt) : undefined,
      deletedAt: updates.deletedAt && new Date(updates.deletedAt),
      updatedAt: undefined,
    } satisfies typeof updates).filter(([, value]) => value !== undefined)

    if (entries.length === 0) {
      throw new Error(loc.no.error.messages.missing_data)
    }

    const data = await db
      .update(users)
      .set(Object.fromEntries(entries))
      .where(eq(users.id, id))
      .returning()

    const user = data[0]
    broadcast('all_users', await UserManager.getAllUsers())
    return user
  }

  static toUserInfo(user: User) {
    const userInfo: UserInfo = { ...user, passwordHash: undefined }
    return { passwordHash: user.passwordHash, userInfo }
  }

  static async adminExists(): Promise<boolean> {
    const { data, error } = await tryCatchAsync(
      db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, 'admin'))
        .limit(1)
    )

    if (error) {
      console.warn(new Date().toISOString(), error.message)
      return false
    }

    return data.length > 0
  }

  static async userExists(email: string): Promise<boolean> {
    const { data, error } = await tryCatchAsync(
      db.query.users.findFirst({ where: eq(users.email, email) })
    )

    if (error) {
      console.warn(new Date().toISOString(), error.message)
      return false
    }

    return !!data
  }

  static async onEditUser(
    socket: TypedSocket,
    request: EventReq<'edit_user'>
  ): Promise<EventRes<'edit_user'>> {
    if (!isEditUserRequest(request)) {
      throw new Error(loc.no.error.messages.invalid_request('EditUserRequest'))
    }

    const actor = await AuthManager.checkAuth(socket, undefined, true)

    const isSelf = actor.id === request.id
    const isAdmin = actor.role === 'admin'

    if (!isSelf && !isAdmin) {
      throw new Error(loc.no.error.messages.insufficient_permissions)
    }

    const targetUser = await UserManager.getUserById(request.id)
    const passwordValid = await AuthManager.isPasswordValid(
      targetUser.passwordHash,
      request.password
    )

    if (!passwordValid && !isAdmin) {
      throw new Error(loc.no.error.messages.incorrect_password)
    }

    const updates: Partial<typeof users.$inferInsert> = {
      email: request.email,
      firstName: request.firstName,
      lastName: request.lastName,
      shortName: request.shortName,
      deletedAt: request.deletedAt,
      passwordHash: request.newPassword
        ? await AuthManager.hash(request.newPassword)
        : undefined,
    }

    // Only admins can set role and createdAt
    if (isAdmin) {
      if (request.role !== undefined) {
        updates.role = request.role
      }
      if (request.createdAt !== undefined) {
        updates.createdAt = request.createdAt
      }
    }

    const updatedUser = await UserManager.updateUser(request.id, updates)
    const { userInfo } = UserManager.toUserInfo(updatedUser)

    console.info(
      new Date().toISOString(),
      socket.id,
      `Updated user '${userInfo.email}'`
    )

    const response: LoginResponse = {
      success: true,
      token: AuthManager.sign(userInfo.id),
      userId: userInfo.id,
    }

    if (isSelf) {
      socket.emit('user_data', response)
    }

    broadcast('all_users', await UserManager.getAllUsers())
    broadcast('all_time_entries', TimeEntryManager.loadTimeEntries())
    if (request.deletedAt !== undefined) {
      RatingManager.recalculate()
      const allSessions = await SessionManager.getAllSessions()
      const results = ResultManager.load()
      broadcast('all_rankings', RatingManager.onGetRatings())
      AchievementManager.publish(results)
      ChugTimeManager.publish(results)
      broadcast('all_sessions', allSessions)
      TournamentManager.publish(socket.id, results.tournaments)
    } else if (request.role !== undefined) TournamentManager.publish(socket.id)
    if (updates.deletedAt !== undefined || updates.role !== undefined)
      broadcastApiTokens(request.id)

    return {
      success: true,
    }
  }

  static async onDeleteUser(
    socket: TypedSocket,
    request: EventReq<'delete_user'>
  ): Promise<EventRes<'delete_user'>> {
    if (!isDeleteUserRequest(request)) {
      throw new Error(
        loc.no.error.messages.invalid_request('DeleteUserRequest')
      )
    }

    await AuthManager.checkAuth(socket, ['admin'])

    const deletedUser = await UserManager.getUserById(request.id)
    database.transaction(() => {
      db.update(users)
        .set({ deletedAt: new Date() })
        .where(eq(users.id, request.id))
        .run()
      TimeEntryManager.deleteTimeEntriesForUser(request.id)
    })()

    console.info(
      new Date().toISOString(),
      socket.id,
      `Deleted user '${deletedUser.email}' and their time entries`
    )

    RatingManager.recalculate()
    broadcast('all_users', await UserManager.getAllUsers())
    broadcastApiTokens(request.id)
    const allSessions = await SessionManager.getAllSessions()
    const results = ResultManager.load()
    broadcast('all_time_entries', results.timeEntries)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    broadcast('all_sessions', allSessions)
    TournamentManager.publish(socket.id, results.tournaments)

    return {
      success: true,
    }
  }

  static async onMergeUsers(
    socket: TypedSocket,
    request: EventReq<'merge_users'>
  ): Promise<EventRes<'merge_users'>> {
    if (!isMergeUsersRequest(request)) {
      throw new Error(
        loc.no.error.messages.invalid_request('MergeUsersRequest')
      )
    }

    await AuthManager.checkAuth(socket, ['admin'])
    const errors = loc.no.user.merge.error
    if (request.source === request.target) throw new Error(errors.same_user)

    const merged = TransactionSource.run(() => {
      const source = UserSource.getActiveById(request.source)
      const target = UserSource.getActiveById(request.target)
      if (!source)
        throw new Error(loc.no.error.messages.not_in_db(request.source))
      if (!target)
        throw new Error(loc.no.error.messages.not_in_db(request.target))

      const conflict = UserSource.findMergeConflict(source.id, target.id)
      if (conflict) throw new Error(errors[conflict])

      return { source: UserSource.merge(source, target), target }
    }, true)

    console.info(
      new Date().toISOString(),
      socket.id,
      `Merged user '${merged.target.email}' into '${merged.source.email}'`
    )

    RatingManager.recalculate()
    const [allUsers, sessions] = await Promise.all([
      UserManager.getAllUsers(),
      SessionManager.getAllSessions(),
    ])
    const results = ResultManager.load()
    broadcast('all_users', allUsers)
    broadcastApiTokens(merged.target.id)
    broadcast('all_sessions', sessions)
    broadcast('all_time_entries', results.timeEntries)
    broadcast('all_matches', results.matches)
    broadcast('all_rankings', RatingManager.onGetRatings())
    AchievementManager.publish(results)
    ChugTimeManager.publish(results)
    TournamentManager.publish(socket.id, results.tournaments)

    return { success: true }
  }

  static async onRegister(
    socket: TypedSocket,
    request: EventReq<'register'>
  ): Promise<EventRes<'register'>> {
    if (!isRegisterRequest(request)) {
      throw new Error(loc.no.error.messages.invalid_request('RegisterRequest'))
    }

    const { data: actor } = await tryCatchAsync(AuthManager.checkAuth(socket))
    const userAlreadyExists = await UserManager.userExists(request.email)
    if (userAlreadyExists) {
      throw new Error(loc.no.error.messages.email_already_exists)
    }

    const isFirstUser = !(await UserManager.adminExists())
    const role = isFirstUser ? 'admin' : (request.role ?? 'user')
    if (!isFirstUser && role !== 'user' && actor?.role !== 'admin')
      throw new Error(loc.no.error.messages.insufficient_permissions)

    const passwordHash = await AuthManager.hash(request.password)

    const newUser = await db
      .insert(users)
      .values({
        email: request.email,
        firstName: request.firstName,
        lastName: request.lastName,
        shortName: request.shortName,
        createdAt: request.createdAt ? new Date(request.createdAt) : undefined,
        passwordHash,
        role,
      })
      .returning()

    const createdUser = newUser.at(0)
    if (!createdUser) throw new Error(loc.no.error.messages.db_failed)

    const { userInfo } = UserManager.toUserInfo(createdUser)

    console.info(
      new Date().toISOString(),
      socket.id,
      `Registered user '${userInfo.email}' with role '${role}'`
    )

    broadcast('all_users', await UserManager.getAllUsers())
    AchievementManager.publish()

    return { success: true }
  }

  static async getAllUsers(): Promise<UserInfo[]> {
    const data = await db.select().from(users).where(isNull(users.deletedAt))
    if (data.length === 0) {
      throw new Error(loc.no.error.messages.not_in_db(loc.no.users.title))
    }

    return data.map(r => UserManager.toUserInfo(r).userInfo)
  }
}
