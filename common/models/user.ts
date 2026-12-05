import type { users } from '../../backend/database/schema'
import { isRecord } from '../utils/utils'
import type { SocketData, SuccessResponse } from './socket.io'

export type User = typeof users.$inferSelect
export type CreateUser = typeof users.$inferInsert
export type UpdateUser = Partial<
  Omit<typeof users.$inferInsert, 'id' | 'passwordHash'>
> & {
  id: User['id']
  newPassword?: string
}
export type UserInfo = Omit<User, 'passwordHash'> & { passwordHash: undefined }

export type LoginResponse = SuccessResponse & SocketData

export type EditUserRequest = UpdateUser & {
  type: 'EditUserRequest'
  password?: string
  role?: User['role']
  createdAt?: User['createdAt']
}

export function isEditUserRequest(data: unknown): data is EditUserRequest {
  if (!isRecord(data)) return false
  return data.type === 'EditUserRequest' && typeof data.id === 'string'
}

export type DeleteUserRequest = {
  type: 'DeleteUserRequest'
  id: User['id']
}

export function isDeleteUserRequest(data: unknown): data is DeleteUserRequest {
  if (!isRecord(data)) return false
  return data.type === 'DeleteUserRequest' && typeof data.id === 'string'
}

export function getUserFullName(
  user: Pick<UserInfo, 'firstName' | 'lastName'>
) {
  return [user.firstName, user.lastName].filter(Boolean).join(' ').trim()
}

export type MergeUsersRequest = {
  type: 'MergeUsersRequest'
  source: User['id']
  target: User['id']
}

export function isMergeUsersRequest(data: unknown): data is MergeUsersRequest {
  if (!isRecord(data)) return false
  return (
    data.type === 'MergeUsersRequest' &&
    typeof data.source === 'string' &&
    typeof data.target === 'string'
  )
}
