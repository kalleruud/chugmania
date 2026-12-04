import { isRecord } from '../utils/utils'
import type { Match } from './match'
import type { TimeEntry } from './timeEntry'

export type RecordingTimes = {
  finishDurationMs: number | null
  chugDurationMs: number | null
}

export type RecordingHolder =
  { kind: 'timeEntry'; entry: TimeEntry } | { kind: 'match'; entry: Match }

export type Recording = {
  id: string
  session: string
  totalPlayers: number
  createdAt: Date
  endedAt: Date | null
  track: string | null
  times: RecordingTimes[]
  holder: RecordingHolder | null
}

export type RecordingTarget = {
  kind: RecordingHolder['kind']
  id: string
}

export type RecordingsRequest = {
  type: 'RecordingsRequest'
  session: string
}

export function isRecordingsRequest(data: unknown): data is RecordingsRequest {
  if (!isRecord(data)) return false
  return data.type === 'RecordingsRequest' && typeof data.session === 'string'
}

export type MoveRecordingRequest = {
  type: 'MoveRecordingRequest'
  recording: string
  target: RecordingTarget
}

export function isMoveRecordingRequest(
  data: unknown
): data is MoveRecordingRequest {
  if (!isRecord(data) || !isRecord(data.target)) return false
  return (
    data.type === 'MoveRecordingRequest' &&
    typeof data.recording === 'string' &&
    (data.target.kind === 'timeEntry' || data.target.kind === 'match') &&
    typeof data.target.id === 'string'
  )
}
