import type { timeEntries } from '../../backend/database/schema'
import type { ParsedRequest } from './socket.io'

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

export type GapType = 'leader' | 'interval'

export function getDrivingDuration(
  entry: Pick<TimeEntry, 'duration' | 'chugDurationMs'>
): number | null {
  if (entry.duration === null || entry.chugDurationMs === null) return null
  return entry.duration - entry.chugDurationMs
}
