import type {
  ExportCsvRequest,
  ExportCsvResponse,
  ImportCsvRequest,
  ImportCsvResponse,
} from '@common/models/importCsv'
import type { AchievementSnapshot, UnlockedAchievement } from './achievement'
import type { ActiveEntryOverrides, SetActiveEntryRequest } from './activeEntry'
import type {
  ApiToken,
  ApiTokenRequest,
  CalendarUrlRequest,
  CalendarUrlResponse,
  CreateApiTokenRequest,
  CreateApiTokenResponse,
  RevealApiTokenResponse,
} from './apiToken'
import type { LoginRequest, RegisterRequest } from './auth'
import type { ChugTimes } from './chugTime'
import type {
  CreateMatchRequest,
  DeleteMatchRequest,
  EditMatchRequest,
  Match,
  MatchBroadcast,
  MatchBroadcastRequest,
  SwapMatchSeatsRequest,
} from './match'
import type { TrackSectorsRequest, TrackSectorsResponse } from './minimap'
import type {
  RecyclePage,
  RecyclePageRequest,
  RecycleRecord,
  RecycleRecordRequest,
  RecycleRequest,
} from './recycleBin'
import type {
  CreateSessionRequest,
  DeleteSessionRequest,
  DeleteSessionSignupRequest,
  EditSessionRequest,
  RsvpSessionRequest,
  SessionWithSignups,
  VoteSessionDateRequest,
} from './session'
import type {
  AbsoluteTimeEntriesRequest,
  AbsoluteTimeEntriesResponse,
  CreateTimeEntryRequest,
  EditTimeEntryRequest,
  TimeEntry,
} from './timeEntry'
import type {
  DeleteTournamentRequest,
  RenameTournamentGroupRequest,
  StartTournamentRequest,
  TournamentConflictResponse,
  TournamentDetails,
  TournamentRequest,
  UpdateTournamentRequest,
} from './tournament'
import type {
  DeleteTrackRequest,
  EditTrackRequest,
  ImportTrackRequest,
  Track,
} from './track'
import type {
  DeleteUserRequest,
  EditUserRequest,
  LoginResponse,
  MergeUsersRequest,
  UserInfo,
} from './user'

export type SuccessResponse = {
  success: true
}

export type ErrorResponse = {
  success: false
  message: string
}

import type { Ranking } from './ranking'

export interface ServerToClientEvents {
  registration_available: (allowSignups: boolean) => void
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

export interface ClientToServerEvents {
  get_recycle_record: (
    request: RecycleRecordRequest,
    callback: (
      response: ({ success: true } & RecycleRecord) | ErrorResponse
    ) => void
  ) => void
  get_recycle_bin: (
    request: RecyclePageRequest,
    callback: (r: ({ success: true } & RecyclePage) | ErrorResponse) => void
  ) => void
  mutate_recycle_bin: (
    request: RecycleRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  create_tournament: (
    request: TournamentRequest,
    callback: (
      response:
        { success: true; details: TournamentDetails | null } | ErrorResponse
    ) => void
  ) => void
  update_tournament: (
    request: UpdateTournamentRequest,
    callback: (
      response:
        | { success: true; details: TournamentDetails | null }
        | ErrorResponse
        | TournamentConflictResponse
    ) => void
  ) => void
  start_tournament: (
    request: StartTournamentRequest,
    callback: (
      response:
        | { success: true; details: TournamentDetails | null }
        | ErrorResponse
        | TournamentConflictResponse
    ) => void
  ) => void
  get_tournament: (
    request: TournamentRequest,
    callback: (
      response:
        { success: true; details: TournamentDetails | null } | ErrorResponse
    ) => void
  ) => void
  rename_tournament_group: (
    request: RenameTournamentGroupRequest,
    callback: (
      response: { success: true; details: TournamentDetails } | ErrorResponse
    ) => void
  ) => void
  delete_tournament: (
    request: DeleteTournamentRequest,
    callback: (
      response: { success: true; details: null } | ErrorResponse
    ) => void
  ) => void

  connect: () => void
  disconnect: () => void
  connect_error: (err: Error) => void
  login: (
    r: LoginRequest,
    callback: (r: LoginResponse | ErrorResponse) => void
  ) => void
  register: (
    r: RegisterRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  get_user_data: (callback: (r: LoginResponse | ErrorResponse) => void) => void
  edit_user: (
    r: EditUserRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  delete_user: (
    r: DeleteUserRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  merge_users: (
    r: MergeUsersRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  post_time_entry: (
    r: CreateTimeEntryRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  edit_time_entry: (
    r: EditTimeEntryRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  create_session: (
    r: CreateSessionRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  edit_session: (
    r: EditSessionRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  rsvp_session: (
    r: RsvpSessionRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  delete_session_signup: (
    r: DeleteSessionSignupRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  vote_session_date: (
    r: VoteSessionDateRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  delete_session: (
    r: DeleteSessionRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  import_csv: (
    r: ImportCsvRequest,
    callback: (r: ImportCsvResponse | ErrorResponse) => void
  ) => void
  export_csv: (
    r: ExportCsvRequest,
    callback: (r: ExportCsvResponse | ErrorResponse) => void
  ) => void
  get_absolute_time_entries: (
    r: AbsoluteTimeEntriesRequest,
    callback: (r: AbsoluteTimeEntriesResponse | ErrorResponse) => void
  ) => void
  create_match: (
    r: CreateMatchRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  edit_match: (
    r: EditMatchRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  delete_match: (
    r: DeleteMatchRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  swap_match_seats: (
    r: SwapMatchSeatsRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  set_active_entry: (
    r: SetActiveEntryRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  edit_track: (
    r: EditTrackRequest,
    callback: (r: { success: true; track: Track } | ErrorResponse) => void
  ) => void
  delete_track: (
    r: DeleteTrackRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  get_match_broadcast: (
    r: MatchBroadcastRequest,
    callback: (r: MatchBroadcast | ErrorResponse) => void
  ) => void
  get_track_sectors: (
    r: TrackSectorsRequest,
    callback: (r: TrackSectorsResponse | ErrorResponse) => void
  ) => void
  import_track: (
    r: ImportTrackRequest,
    callback: (
      r: { success: true; track: Track; created: boolean } | ErrorResponse
    ) => void
  ) => void
  create_api_token: (
    r: CreateApiTokenRequest,
    callback: (r: CreateApiTokenResponse | ErrorResponse) => void
  ) => void
  revoke_api_token: (
    r: ApiTokenRequest,
    callback: (r: SuccessResponse | ErrorResponse) => void
  ) => void
  reveal_api_token: (
    r: ApiTokenRequest,
    callback: (r: RevealApiTokenResponse | ErrorResponse) => void
  ) => void
  get_calendar_url: (
    r: CalendarUrlRequest,
    callback: (r: CalendarUrlResponse | ErrorResponse) => void
  ) => void
}

export interface InterServerEvents {
  ping: () => void
}

export interface SocketData {
  token: string
  userId: string
}

// ---------- helpers & types ----------
type RequestOf<F> = F extends (...args: infer P) => void
  ? P extends [infer R, infer C]
    ? C extends (...args: never[]) => unknown
      ? R
      : never
    : P extends [infer C]
      ? C extends (...args: never[]) => unknown
        ? undefined
        : C
      : undefined
  : never

type CallbackOf<F> = F extends (...args: infer P) => void
  ? P extends [unknown, infer C]
    ? C
    : P extends [infer C]
      ? C extends (...args: never[]) => unknown
        ? C
        : undefined
      : undefined
  : undefined

type ResponseOf<F> =
  CallbackOf<F> extends (res: infer R) => void ? R : undefined

type HasCallback<F> = CallbackOf<F> extends undefined ? false : true

// --- helpers that accept an event key (Ev) ---
export type EventReq<Ev extends keyof ClientToServerEvents> = RequestOf<
  ClientToServerEvents[Ev]
>

export type EventCb<Ev extends keyof ClientToServerEvents> = CallbackOf<
  ClientToServerEvents[Ev]
>

export type EventRes<Ev extends keyof ClientToServerEvents> = ResponseOf<
  ClientToServerEvents[Ev]
>

export type EventHasCallback<Ev extends keyof ClientToServerEvents> =
  HasCallback<ClientToServerEvents[Ev]>
