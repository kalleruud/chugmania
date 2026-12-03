import { isRecord } from '../utils/utils'

export const recycleTables: RecycleTable[] = [
  'users',
  'tracks',
  'sessions',
  'timeEntries',
  'matches',
  'sessionSignups',
  'tournaments',
  'tournamentStages',
  'tournamentGroups',
  'tournamentPlayers',
  'tournamentMatches',
  'tournamentMatchSlots',
  'webhookCaptures',
  'webhookEvents',
]

export type RecycleTable =
  | 'users'
  | 'tracks'
  | 'sessions'
  | 'timeEntries'
  | 'matches'
  | 'sessionSignups'
  | 'tournaments'
  | 'tournamentStages'
  | 'tournamentGroups'
  | 'tournamentPlayers'
  | 'tournamentMatches'
  | 'tournamentMatchSlots'
  | 'webhookCaptures'
  | 'webhookEvents'

export const RECYCLE_PAGE_SIZE = 50
export const RECYCLE_MAX_PAGE_SIZE = 200

export type RecycleItem = {
  table: RecycleTable
  id: string
  title: string
  deletedAt: Date
}

export type RecyclePage = {
  items: RecycleItem[]
  total: number
}

export type RecycleRecord = {
  record: Record<string, unknown>
  relations: Record<string, RecycleTable>
}

export type RecyclePageRequest = {
  offset: number
  limit: number
}

export type RecycleRequest = {
  table: RecycleTable
  id: string
  action: 'restore' | 'delete'
}

export type RecycleRecordRequest = Pick<RecycleRequest, 'table' | 'id'>

export function isRecyclePageRequest(
  value: unknown
): value is RecyclePageRequest {
  return (
    isRecord(value) &&
    Number.isInteger(value.offset) &&
    Number.isInteger(value.limit) &&
    Number(value.offset) >= 0 &&
    Number(value.limit) > 0 &&
    Number(value.limit) <= RECYCLE_MAX_PAGE_SIZE
  )
}

export function isRecycleRecordRequest(
  value: unknown
): value is RecycleRecordRequest {
  return (
    isRecord(value) &&
    typeof value.table === 'string' &&
    recycleTables.some(table => table === value.table) &&
    typeof value.id === 'string'
  )
}

export function isRecycleRequest(value: unknown): value is RecycleRequest {
  return (
    isRecord(value) &&
    (value.action === 'restore' || value.action === 'delete') &&
    isRecycleRecordRequest(value)
  )
}
