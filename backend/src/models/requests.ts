import loc from '@common/locale/locales'
import { csvTables } from '@common/models/importCsv'
import { MATCH_STAGE_CODES, type MatchStage } from '@common/models/match'
import { RECYCLE_MAX_PAGE_SIZE, recycleTables } from '@common/models/recycleBin'
import { MAX_TOURNAMENT_GROUP_NAME_LENGTH } from '@common/models/tournament'
import { createInsertSchema } from 'drizzle-zod'
import { z } from 'zod'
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

function tagged<T extends string, S extends z.ZodRawShape>(type: T, fields: S) {
  return z.object({ type: z.literal(type), ...fields }).describe(type)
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

export const matchStage = z.custom<MatchStage>(value => {
  if (typeof value !== 'string') return false
  if (Object.hasOwn(MATCH_STAGE_CODES, value)) return true
  if (!/^round_[1-9]\d*$/.test(value)) return false
  const size = Number(value.slice(6))
  return (
    Number.isSafeInteger(size) &&
    size >= 32 &&
    Number.isInteger(Math.log2(size))
  )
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

const token = tagged('ApiTokenRequest', { id })
const record = z
  .object({ table: z.enum(recycleTables), id })
  .describe('RecycleRecordRequest')
const csv = z.object({ table: z.enum(csvTables) }).describe('ExportCsvRequest')

export const requests = {
  login: tagged('LoginRequest', credentials),
  register: tagged('RegisterRequest', {
    ...profile.shape,
    password: credentials.password,
    lastName: z.string(),
    shortName: z.string(),
  }),
  edit_user: tagged('EditUserRequest', {
    ...profile.partial().shape,
    id,
    deletedAt,
    password: credentials.password.optional(),
    newPassword: z.string().optional(),
  }),
  delete_user: tagged('DeleteUserRequest', { id }),
  merge_users: tagged('MergeUsersRequest', { source: id, target: id }),
  create_session: tagged('CreateSessionRequest', {
    ...session.shape,
    id: id.optional(),
  }),
  edit_session: tagged('EditSessionRequest', {
    ...session.partial().shape,
    id,
    deletedAt,
    dateOptions: dates.nullish(),
    dateVotingClosed: z.boolean().optional(),
  }),
  rsvp_session: tagged('RsvpSessionRequest', signup.shape),
  vote_session_date: tagged('VoteSessionDateRequest', { session: id, dates }),
  delete_session_signup: tagged('DeleteSessionSignupRequest', { id }),
  delete_session: tagged('DeleteSessionRequest', { id }),
  post_time_entry: tagged('CreateTimeEntryRequest', {
    ...lap.shape,
    id: id.optional(),
    createdAt: date.optional(),
    webhookCapture: id.nullish(),
  }),
  edit_time_entry: tagged('EditTimeEntryRequest', {
    ...lap.shape,
    id,
    deletedAt,
    createdAt: date.optional(),
    updatedAt: date.nullish(),
  }),
  create_match: tagged('CreateMatchRequest', {
    ...match.shape,
    webhookCapture: id.nullish(),
  }),
  edit_match: tagged('EditMatchRequest', { ...match.shape, id, deletedAt }),
  delete_match: tagged('DeleteMatchRequest', { id }),
  swap_match_seats: tagged('SwapMatchSeatsRequest', { id }),
  set_active_entry: tagged('SetActiveEntryRequest', {
    session: id,
    entry: z.object({ kind: z.enum(['match', 'timeEntry']), id }).nullable(),
  }),
  create_tournament: tournament,
  get_tournament: tournament,
  update_tournament: z.object({ config, configKey: z.string() }),
  start_tournament: tournament.extend({ previewKey: z.string() }),
  rename_tournament_group: tournament.extend({
    groupId: id,
    name: z.string().trim().min(1).max(MAX_TOURNAMENT_GROUP_NAME_LENGTH),
  }),
  delete_tournament: tournament.extend({ deleteRelatedResults: z.boolean() }),
  import_track: tagged('ImportTrackRequest', { url: z.string() }),
  edit_track: tagged('EditTrackRequest', {
    id,
    nickname: z.string().nullable(),
  }),
  delete_track: tagged('DeleteTrackRequest', { id }),
  get_track_sectors: tagged('TrackSectorsRequest', { track: id }),
  create_api_token: tagged('CreateApiTokenRequest', {
    name: z.string(),
    expiresAt: z.number().nullish(),
  }),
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
