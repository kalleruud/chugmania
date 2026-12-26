import type { EntryStatus } from '@common/models/entry'
import { type Match } from './match'
import type { EventReq } from './socket.io'
import type { TimeEntry } from './timeEntry'

export const previewVisibilities = [
  'visible',
  'hide_tracks',
  'groups_only',
  'stats_only',
] as const
export type TournamentConfig = EventReq<'update_tournament'>['config']
export type EliminationType = TournamentConfig['eliminationType']
export type TournamentStatus = 'draft' | 'started'
export type PreviewVisibility = (typeof previewVisibilities)[number]

export type Participant = {
  user: string
  rating: number
  globalRank: number | null
  admission: number
  groupId: string | null
  publishedRank?: number | null
}

export type Slot = (
  | { kind: 'player'; user: string }
  | { kind: 'group_rank'; groupId: string; rank: number }
  | { kind: 'match_winner' | 'match_loser'; matchId: string }
) & { override?: string }

export type TournamentGroup = { id: string; name: string; position: number }

export type TournamentFixture = {
  id: string
  groupId: string | null
  bracket: 'group' | 'upper' | 'lower' | 'final'
  round: number
  order: number
  slot1: Slot
  slot2: Slot
  match: Match
}

export type TournamentState = {
  id: string
  config: TournamentConfig
  participants: Participant[]
  groups: TournamentGroup[]
  fixtures: TournamentFixture[]
  tieBreakers: TimeEntry[]
  frozenAt: Date | null
  notReadyReason: string | null
  cancelled: boolean
}

export type Standing = {
  user: string
  rank: number
  wins: number
  losses: number
  matchesPlayed: number
  winPercentage: number
  explanation: 'head_to_head' | 'tie_breaker' | null
  qualifies: boolean
  resolved: boolean
}

export type TournamentSchedule = {
  startsAt: Partial<Record<string, number>>
  lateAfter: number
  endsAt: number
  pace: { gap: number; usual: number } | null
}

export type TournamentDetails = {
  status: TournamentStatus
  canConfigure: boolean
  configKey: string | null
  previewKey: string | null
  id: string
  config: TournamentConfig
  cancelled: boolean
  notReadyReason: string | null
  participants: Participant[]
  groups: (TournamentGroup & {
    code: string
    standings: Standing[]
    progress: { decided: number; total: number }
  })[]
  matches: Match[]
  tieBreakers: (TimeEntry & { required: boolean })[]
  standings: { user: string; rank: number }[]
  completed: boolean
  progress: {
    decided: number
    total: number
    groupDecided: number
    groupTotal: number
  }
  workloadSummary: {
    participants: number
    groups: number
    matches: number
    minMatches: number
    maxMatches: number
  }
  schedule: TournamentSchedule | null
}

export type TournamentConflictResponse = {
  success: false
  message: string
  details: TournamentDetails | null
}

export const MAX_TOURNAMENT_GROUP_NAME_LENGTH = 100

export type MatchResult = { status: EntryStatus; winner: string | null }
export type StartTournamentRequest = EventReq<'start_tournament'>
export type UpdateTournamentRequest = EventReq<'update_tournament'>
