import type { matches } from '../../backend/database/schema'
import type { EventReq, ParsedRequest } from './socket.io'

export const MATCH_STAGE_CODES = {
  group: 'GS',
  eight: 'EF',
  quarter: 'QF',
  semi: 'SF',
  bronze: 'BF',
  final: 'F',
  loser_eight: 'LEF',
  loser_quarter: 'LQF',
  loser_semi: 'LSF',
  loser_bronze: 'LBF',
  loser_final: 'LF',
  grand_final: 'GF',
  grand_final_reset: 'GFR',
} as const

export type MatchStage = keyof typeof MATCH_STAGE_CODES | `round_${number}`

export type Match = typeof matches.$inferSelect & {
  tournament?: {
    id: string
    groupId: string | null
    label: string
    slot1: string
    slot2: string
    editableSlots: ('user1' | 'user2')[]
    readOnly: boolean
    awarded: boolean
  }
}
export type CreateMatch = typeof matches.$inferInsert

export type CreateMatchRequest = EventReq<'create_match'>
export type EditMatchRequest = ParsedRequest<'edit_match'>

export type BroadcastSeat = {
  chug: number | null
  finish: number | null
  splits: Partial<Record<number, number>>
  respawn: number | null
}

export type MatchBroadcast = {
  success: true
  match: Match
  elapsed: number
  running: boolean
  ended: boolean
  pending: boolean
  laps: number
  sectors: number
  seats: BroadcastSeat[]
}
