import type { Match } from './match'
import type { SuccessResponse } from './socket.io'

export type BroadcastSeat = {
  chug: number | null
  finish: number | null
  // Keyed by sector, counted from 1 across the whole race.
  splits: Partial<Record<number, number>>
  respawn: number | null
}

export type BroadcastTiming = {
  capture: string | null
  elapsed: number
  running: boolean
  ended: boolean
  // The race has ended, but a missing event may still hold its result.
  pending: boolean
  laps: number
  sectors: number
  seats: BroadcastSeat[]
}

export type MatchBroadcast = SuccessResponse &
  BroadcastTiming & { match: Match }
