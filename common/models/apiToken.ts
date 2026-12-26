import { DateTime } from 'luxon'
import { DEFAULT_ZONE } from '../utils/date'
import type { SuccessResponse } from './socket.io'

export const MAX_API_TOKENS = 10
export const CALENDAR_TOKEN_NAME = 'calendar'
export const MAX_API_TOKEN_NAME_LENGTH = 64

export function defaultApiTokenExpiry(now = new Date()): Date {
  return DateTime.fromJSDate(now, { zone: DEFAULT_ZONE })
    .plus({ days: 30 })
    .toJSDate()
}

export type ApiToken = {
  id: string
  user: string
  name: string
  hint: string
  createdAt: number
  expiresAt: number | null
  lastUsedAt: number | null
}

export type CalendarUrlRequest = {
  type: 'CalendarUrlRequest'
}

export type CreateApiTokenResponse = SuccessResponse & {
  token: ApiToken
  value: string
}

export type RevealApiTokenResponse = SuccessResponse & { value: string }

export type CalendarUrlResponse = SuccessResponse & {
  path: string
  created: boolean
}

export function isApiTokenExpired(
  token: Pick<ApiToken, 'expiresAt'>,
  now = Date.now()
): boolean {
  return token.expiresAt !== null && token.expiresAt <= now
}
