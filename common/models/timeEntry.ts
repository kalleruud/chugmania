import type { timeEntries } from '../../backend/database/schema'
import { isRecord } from '../utils/utils'

export const timeEntryFields = [
  'id',
  'createdAt',
  'updatedAt',
  'deletedAt',
  'user',
  'track',
  'session',
  'webhookCapture',
  'chugDurationMs',
  'duration',
  'status',
  'tieBreaker',
  'amount',
  'comment',
] satisfies (keyof typeof timeEntries.$inferSelect)[]

export type TimeEntry = Pick<
  typeof timeEntries.$inferSelect,
  (typeof timeEntryFields)[number]
>
export type CreateTimeEntry = typeof timeEntries.$inferInsert

export type CreateTimeEntryRequest = {
  type: 'CreateTimeEntryRequest'
} & CreateTimeEntry

export function isCreateTimeEntryRequest(
  data: unknown
): data is CreateTimeEntryRequest {
  if (!isRecord(data)) return false
  return data.type === 'CreateTimeEntryRequest'
}

export type EditTimeEntryRequest = Partial<CreateTimeEntry> & {
  type: 'EditTimeEntryRequest'
  id: TimeEntry['id']
}

export function isEditTimeEntryRequest(
  data: unknown
): data is EditTimeEntryRequest {
  if (!isRecord(data)) return false
  return data.type === 'EditTimeEntryRequest' && typeof data.id === 'string'
}

export type LeaderboardEntryGap =
  | {
      position: number
      next?: number
      previous?: number
      leader?: number
    }
  | {
      position: 1
      next?: number
      previous: undefined
      leader: undefined
    }

export type LeaderboardEntry = Omit<TimeEntry, 'track'> & {
  gap?: LeaderboardEntryGap
}

export type GapType = 'leader' | 'interval'
