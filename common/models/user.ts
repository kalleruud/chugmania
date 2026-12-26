import type { users } from '../../backend/database/schema'
import type { EventReq, SocketData, SuccessResponse } from './socket.io'

export type User = typeof users.$inferSelect

export type UserInfo = Omit<User, 'passwordHash'> & { passwordHash: undefined }

export type LoginResponse = SuccessResponse & SocketData

export type EditUserRequest = EventReq<'edit_user'>

export function getUserFullName(
  user: Pick<UserInfo, 'firstName' | 'lastName'>
) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
}
