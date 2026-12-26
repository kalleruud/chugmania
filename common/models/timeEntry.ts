import type { timeEntries } from '../../backend/database/schema'
import type { ParsedRequest, SuccessResponse } from './socket.io'
import type { Track } from './track'
import type { User } from './user'

export type TimeEntry = typeof timeEntries.$inferSelect
export type CreateTimeEntry = typeof timeEntries.$inferInsert

export type EditTimeEntryRequest = ParsedRequest<'edit_time_entry'>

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

export type AbsoluteTimeEntriesRequest = {
  type: 'AbsoluteTimeEntriesRequest'
} & (
  | {
      user: User['id']
    }
  | {
      track: Track['id']
    }
)

export type AbsoluteTimeEntriesResponse = SuccessResponse & {
  entries: LeaderboardEntry[]
}

export type GapType = 'leader' | 'interval'

export function getDrivingDuration(
  entry: Pick<TimeEntry, 'duration' | 'chugDurationMs'>
): number | null {
  if (entry.duration === null || entry.chugDurationMs === null) return null
  return entry.duration - entry.chugDurationMs
}
