import type { z } from 'zod'
import type { requests } from '../../backend/src/models/requests'
import type { AchievementSnapshot, UnlockedAchievement } from './achievement'
import type { ActiveEntryOverrides } from './activeEntry'
import type {
  ApiToken,
  CalendarUrlResponse,
  CreateApiTokenResponse,
  RevealApiTokenResponse,
} from './apiToken'
import type { MatchBroadcast } from './broadcast'
import type { ChugTimes } from './chugTime'
import type { ExportCsvResponse, ImportCsvResponse } from './importCsv'
import type { Match } from './match'
import type { TrackSectorsResponse } from './minimap'
import type { Ranking } from './ranking'
import type { RecyclePage, RecycleRecord } from './recycleBin'
import type { SessionWithSignups } from './session'
import type { TimeEntry } from './timeEntry'
import type {
  TournamentConflictResponse,
  TournamentDetails,
} from './tournament'
import type { Track } from './track'
import type { LoginResponse, UserInfo } from './user'

export type SuccessResponse = {
  success: true
}

export type ErrorResponse = {
  success: false
  message: string
}

export interface ServerToClientEvents {
  registration_available: (allowSignups: boolean) => void
  server_version: (version: string, repository: string) => void
  recycle_bin_changed: () => void
  all_tournaments: (
    tournaments: TournamentDetails[],
    actor?: string | null
  ) => void
  user_data: (r: EventRes<'get_user_data'>) => void
  all_users: (r: UserInfo[]) => void
  all_tracks: (r: Track[]) => void
  all_time_entries: (r: TimeEntry[]) => void
  all_sessions: (r: SessionWithSignups[]) => void
  all_matches: (r: Match[]) => void
  all_rankings: (r: Ranking[]) => void
  all_achievements: (r: AchievementSnapshot) => void
  achievement_unlocked: (r: UnlockedAchievement[]) => void
  all_chug_times: (r: ChugTimes) => void
  active_entry_overrides: (r: ActiveEntryOverrides) => void
  api_tokens: (r: ApiToken[], revokedByAdmin?: string) => void
}

type Requests = typeof requests
type Details = SuccessResponse & { details: TournamentDetails | null }
type Results = {
  get_recycle_record: SuccessResponse & RecycleRecord
  get_recycle_bin: SuccessResponse & RecyclePage
  create_tournament: Details
  preview_tournament: SuccessResponse & { details: TournamentDetails }
  update_tournament: Details | TournamentConflictResponse
  start_tournament: Details | TournamentConflictResponse
  get_tournament: Details
  rename_tournament_group: SuccessResponse & { details: TournamentDetails }
  delete_tournament: SuccessResponse & { details: null }
  login: LoginResponse
  get_user_data: LoginResponse
  import_csv: ImportCsvResponse
  export_csv: ExportCsvResponse
  edit_track: SuccessResponse & { track: Track }
  get_match_broadcast: MatchBroadcast
  get_track_sectors: TrackSectorsResponse
  import_track: SuccessResponse & { track: Track; created: boolean }
  create_api_token: CreateApiTokenResponse
  reveal_api_token: RevealApiTokenResponse
  get_calendar_url: CalendarUrlResponse
}

export type ClientToServerEvents = {
  [E in keyof Requests]: (
    request: EventReq<E>,
    callback: (r: EventRes<E>) => void
  ) => void
} & {
  get_user_data: (callback: (r: EventRes<'get_user_data'>) => void) => void
  get_calendar_url: (
    callback: (r: EventRes<'get_calendar_url'>) => void
  ) => void
}

export interface InterServerEvents {
  ping: () => void
}

export interface SocketData {
  token: string
  userId: string
}

export type EventReq<E extends keyof ClientToServerEvents> =
  E extends keyof Requests ? z.input<Requests[E]> : undefined
export type EventRes<E extends keyof ClientToServerEvents> =
  ErrorResponse | (E extends keyof Results ? Results[E] : SuccessResponse)
export type ParsedRequest<E extends keyof Requests> = z.output<Requests[E]>
