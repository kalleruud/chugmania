import type { users } from '../../backend/database/schema'
import type { SocketData, SuccessResponse } from './socket.io'

export type User = typeof users.$inferSelect

export type UserInfo = Omit<User, 'passwordHash'> & { passwordHash: undefined }

export type LoginResponse = SuccessResponse & SocketData

export function getUserFullName(
  user: Pick<UserInfo, 'firstName' | 'lastName'>
) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
}
