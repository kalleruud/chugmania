import type { EventReq } from './socket.io'

export const recycleTables = [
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
] satisfies (keyof typeof import('../../backend/database/schema'))[]

export type RecycleTable = (typeof recycleTables)[number]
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

export type RecycleRequest = EventReq<'mutate_recycle_bin'>
export type RecycleRecordRequest = EventReq<'get_recycle_record'>
export type RecyclePageRequest = EventReq<'get_recycle_bin'>
