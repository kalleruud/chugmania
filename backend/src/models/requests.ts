import loc from '@common/locale/locales'
import { csvTables } from '@common/models/importCsv'
import { RECYCLE_MAX_PAGE_SIZE, recycleTables } from '@common/models/recycleBin'
import { MAX_TOURNAMENT_GROUP_NAME_LENGTH } from '@common/models/tournament'
import { createInsertSchema } from 'drizzle-zod'
import { z } from 'zod'
import { matchStage } from '../../database/matchStage'
import {
  matches,
  sessions,
  sessionSignups,
  timeEntries,
  tournaments,
  users,
} from '../../database/schema'

export function parseRequest<S extends z.ZodType>(
  schema: S,
  raw: z.input<S>,
  message?: string
): z.output<S> {
  const result = schema.safeParse(raw)
  if (!result.success)
    throw new Error(
      message ??
        loc.no.error.messages.invalid_request(schema.description ?? 'Request')
    )
  return result.data
}

const id = z.string()
const date = z.union([
  z.date(),
  z.iso.datetime({ offset: true }).pipe(z.coerce.date()),
])
const dates = z.array(z.number())
const deletedAt = date.nullish()
const profile = createInsertSchema(users, { createdAt: date.optional() }).pick({
  email: true,
  firstName: true,
  lastName: true,
  shortName: true,
  role: true,
  createdAt: true,
})
const credentials = { email: profile.shape.email, password: z.string() }

const session = createInsertSchema(sessions, { date: date.nullish() }).pick({
  name: true,
  description: true,
  location: true,
  status: true,
  date: true,
})
const signup = createInsertSchema(sessionSignups).pick({
  session: true,
  user: true,
  response: true,
})

const lap = createInsertSchema(timeEntries, {
  amount: z.number().optional(),
}).pick({
  user: true,
  track: true,
  session: true,
  duration: true,
  chugDurationMs: true,
  amount: true,
  status: true,
  tieBreaker: true,
  comment: true,
})
const match = createInsertSchema(matches, { stage: matchStage.nullish() }).pick(
  {
    user1: true,
    user2: true,
    track: true,
    session: true,
    winner: true,
    duration: true,
    status: true,
    stage: true,
    comment: true,
    user1DurationMs: true,
    user2DurationMs: true,
    user1ChugDurationMs: true,
    user2ChugDurationMs: true,
  }
)

const tournament = z.object({ session: id })
const config = tournament.extend({
  owner: id.nullable(),
  previewVisibility: z.enum(tournaments.previewVisibility.enumValues),
  groupsCount: z.int().positive(),
  advancementCount: z.int().positive(),
  eliminationType: z.enum(tournaments.eliminationType.enumValues),
  stageTracks: z.partialRecord(matchStage, z.array(id)),
  tieBreakerTrack: id.nullable(),
})

const byId = z.object({ id })
const token = byId.describe('ApiTokenRequest')
const record = z
  .object({ table: z.enum(recycleTables), id })
  .describe('RecycleRecordRequest')
const csv = z.object({ table: z.enum(csvTables) }).describe('ExportCsvRequest')

export const requests = {
  login: z.object(credentials).describe('LoginRequest'),
  register: profile
    .extend({
      password: credentials.password,
      lastName: z.string(),
      shortName: z.string(),
    })
    .describe('RegisterRequest'),
  edit_user: profile
    .partial()
    .extend({
      id,
      deletedAt,
      password: credentials.password.optional(),
      newPassword: z.string().optional(),
    })
    .describe('EditUserRequest'),
  delete_user: byId.describe('DeleteUserRequest'),
  merge_users: z
    .object({ source: id, target: id })
    .describe('MergeUsersRequest'),
  create_session: session
    .extend({ id: id.optional() })
    .describe('CreateSessionRequest'),
  edit_session: session
    .partial()
    .extend({
      id,
      deletedAt,
      dateOptions: dates.nullish(),
      dateVotingClosed: z.boolean().optional(),
    })
    .describe('EditSessionRequest'),
  rsvp_session: signup.describe('RsvpSessionRequest'),
  vote_session_date: z
    .object({ session: id, dates })
    .describe('VoteSessionDateRequest'),
  delete_session_signup: byId.describe('DeleteSessionSignupRequest'),
  delete_session: byId.describe('DeleteSessionRequest'),
  post_time_entry: lap
    .extend({
      id: id.optional(),
      createdAt: date.optional(),
      webhookCapture: id.nullish(),
    })
    .describe('CreateTimeEntryRequest')
    .refine(({ user, track, session }) => !!(user || track || session)),
  edit_time_entry: lap
    .extend({
      id,
      deletedAt,
      createdAt: date.optional(),
      updatedAt: date.nullish(),
    })
    .describe('EditTimeEntryRequest'),
  create_match: match
    .extend({ webhookCapture: id.nullish() })
    .describe('CreateMatchRequest')
    .refine(
      ({ user1, user2, track, session }) =>
        !!(user1 || user2 || track || session)
    ),
  edit_match: match.extend({ id, deletedAt }).describe('EditMatchRequest'),
  delete_match: byId.describe('DeleteMatchRequest'),
  swap_match_seats: byId.describe('SwapMatchSeatsRequest'),
  set_active_entry: z
    .object({
      session: id,
      entry: z.object({ kind: z.enum(['match', 'timeEntry']), id }).nullable(),
    })
    .describe('SetActiveEntryRequest'),
  create_tournament: tournament,
  get_tournament: tournament,
  update_tournament: z.object({ config, configKey: z.string() }),
  start_tournament: tournament.extend({ previewKey: z.string() }),
  rename_tournament_group: tournament.extend({
    groupId: id,
    name: z.string().trim().min(1).max(MAX_TOURNAMENT_GROUP_NAME_LENGTH),
  }),
  delete_tournament: tournament.extend({ deleteRelatedResults: z.boolean() }),
  import_track: z.object({ url: z.string() }).describe('ImportTrackRequest'),
  edit_track: z
    .object({
      id,
      nickname: z.string().nullable(),
    })
    .describe('EditTrackRequest'),
  delete_track: byId.describe('DeleteTrackRequest'),
  get_track_sectors: z.object({ track: id }).describe('TrackSectorsRequest'),
  create_api_token: z
    .object({
      name: z.string(),
      expiresAt: z.number().nullish(),
    })
    .describe('CreateApiTokenRequest'),
  revoke_api_token: token,
  reveal_api_token: token,
  get_recycle_record: record,
  get_recycle_bin: z
    .object({
      offset: z.int().nonnegative(),
      limit: z.int().positive().max(RECYCLE_MAX_PAGE_SIZE),
    })
    .describe('RecyclePageRequest'),
  mutate_recycle_bin: record
    .extend({ action: z.enum(['restore', 'delete']) })
    .describe('RecycleRequest'),
  import_csv: csv.extend({ content: z.string() }).describe('ImportCsvRequest'),
  export_csv: csv,
}
