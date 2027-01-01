import loc from '@common/locale/locales'
import { csvTables } from '@common/models/importCsv'
import { RECYCLE_MAX_PAGE_SIZE, recycleTables } from '@common/models/recycleBin'
import type { EventReq, ParsedRequest } from '@common/models/socket.io'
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

type Event = keyof typeof requests

export function safeParseRequest<E extends Event>(
  event: E,
  raw: unknown
): z.ZodSafeParseResult<ParsedRequest<E>>
export function safeParseRequest(event: Event, raw: unknown) {
  return requests[event].safeParse(raw)
}

export function parseRequest<E extends Event>(
  event: E,
  raw: EventReq<E>,
  message?: string
): ParsedRequest<E> {
  const result = safeParseRequest(event, raw)
  if (!result.success)
    throw new Error(message ?? loc.no.error.messages.invalid_request(event))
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
  groupsCount: z.int().nonnegative(),
  advancementCount: z.int().nonnegative(),
  eliminationType: z.enum(tournaments.eliminationType.enumValues),
  stageTracks: z.partialRecord(matchStage, z.array(id)),
  tieBreakerTrack: id.nullable(),
})

const byId = z.object({ id })
const record = z.object({ table: z.enum(recycleTables), id })
const csv = z.object({ table: z.enum(csvTables) })

export const requests = {
  login: z.object(credentials),
  register: profile.extend({
    password: credentials.password,
    lastName: z.string(),
    shortName: z.string(),
  }),
  edit_user: profile.partial().extend({
    id,
    deletedAt,
    password: credentials.password.optional(),
    newPassword: z.string().optional(),
  }),
  delete_user: byId,
  merge_users: z.object({ source: id, target: id }),
  create_session: session.extend({ id: id.optional() }),
  edit_session: session.partial().extend({
    id,
    deletedAt,
    dateOptions: dates.nullish(),
    dateVotingClosed: z.boolean().optional(),
  }),
  rsvp_session: signup,
  vote_session_date: z.object({ session: id, dates }),
  delete_session_signup: byId,
  delete_session: byId,
  post_time_entry: lap
    .extend({
      id: id.optional(),
      createdAt: date.optional(),
      webhookCapture: id.nullish(),
    })
    .refine(({ user, track, session }) => !!(user || track || session)),
  edit_time_entry: lap.extend({
    id,
    deletedAt,
    createdAt: date.optional(),
    updatedAt: date.nullish(),
  }),
  create_match: match
    .extend({ webhookCapture: id.nullish() })
    .refine(
      ({ user1, user2, track, session }) =>
        !!(user1 || user2 || track || session)
    ),
  edit_match: match.extend({ id, deletedAt }),
  delete_match: byId,
  swap_match_seats: byId,
  set_active_entry: z.object({
    session: id,
    entry: z.object({ kind: z.enum(['match', 'timeEntry']), id }).nullable(),
  }),
  create_tournament: config
    .omit({ owner: true })
    .partial()
    .required({ session: true }),
  preview_tournament: config,
  get_tournament: tournament,
  update_tournament: z.object({ config, configKey: z.string() }),
  start_tournament: tournament.extend({ previewKey: z.string() }),
  rename_tournament_group: tournament.extend({
    groupId: id,
    name: z.string().trim().min(1).max(MAX_TOURNAMENT_GROUP_NAME_LENGTH),
  }),
  delete_tournament: tournament.extend({ deleteRelatedResults: z.boolean() }),
  import_track: z.object({ url: z.string() }),
  edit_track: z.object({
    id,
    nickname: z.string().nullable(),
  }),
  delete_track: byId,
  get_match_broadcast: byId,
  get_track_sectors: z.object({ track: id }),
  create_api_token: z.object({
    name: z.string(),
    expiresAt: z.number().nullish(),
  }),
  revoke_api_token: byId,
  reveal_api_token: byId,
  get_recycle_record: record,
  get_recycle_bin: z.object({
    offset: z.int().nonnegative(),
    limit: z.int().positive().max(RECYCLE_MAX_PAGE_SIZE),
  }),
  mutate_recycle_bin: record.extend({ action: z.enum(['restore', 'delete']) }),
  import_csv: csv.extend({ content: z.string() }),
  export_csv: csv,
}
