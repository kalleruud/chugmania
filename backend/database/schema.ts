import { entryStatuses } from '@common/models/entry'
import { previewVisibilities } from '@common/models/tournament'
import { sql } from 'drizzle-orm'
import {
  blob,
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core'
import { randomUUID } from 'node:crypto'
import type { MatchStage } from '../../common/models/match'
import type { RoutePointKind } from '../../common/models/minimap'
import type { Slot, TournamentStatus } from '../../common/models/tournament'
import type { Game, Platform } from '../../common/models/track'

const metadata = {
  id: text().primaryKey().$defaultFn(randomUUID),
  updatedAt: integer('updated_at', { mode: 'timestamp_ms' }).$onUpdateFn(
    () => new Date()
  ),
  createdAt: integer('created_at', { mode: 'timestamp_ms' })
    .notNull()
    .$defaultFn(() => new Date()),
  deletedAt: integer('deleted_at', { mode: 'timestamp_ms' }),
}

export type UserRole = typeof users.$inferSelect.role
export type SessionResponse = typeof sessionSignups.$inferSelect.response
export type SessionStatus = typeof sessions.$inferSelect.status

export type { MatchStage } from '../../common/models/match'

export const users = sqliteTable('users', {
  ...metadata,
  email: text().notNull().unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name'),
  shortName: text('short_name').unique(),
  passwordHash: blob('password_hash', { mode: 'buffer' }).notNull(),
  role: text({ enum: ['admin', 'moderator', 'user'] })
    .notNull()
    .$default(() => 'user'),
})

export type TrackLevel = 'white' | 'green' | 'blue' | 'red' | 'black' | 'custom'
export const tracks = sqliteTable('tracks', {
  ...metadata,
  level: text().$type<TrackLevel>(),
  mapType: text('map_type'),
  game: text().$type<Game>().notNull(),
  platform: text().$type<Platform>(),
  uid: text().unique(),
  mapId: text('map_id'),
  exchangeId: integer('exchange_id'),
  name: text().notNull(),
  nickname: text(),
  author: text(),
  authorId: text('author_id'),
  environment: text(),
  authorMedalMs: integer('author_medal_ms'),
  goldMedalMs: integer('gold_medal_ms'),
  silverMedalMs: integer('silver_medal_ms'),
  bronzeMedalMs: integer('bronze_medal_ms'),
  isLaps: integer('is_laps', { mode: 'boolean' }),
  totalLaps: integer('total_laps'),
  checkpointsPerLap: integer('checkpoints_per_lap'),
})

export type TrackMetadataStatus = 'ready' | 'unavailable'

export const trackMetadata = sqliteTable('track_metadata', {
  ...metadata,
  track: text()
    .notNull()
    .unique()
    .references(() => tracks.id, { onDelete: 'cascade' }),
  status: text().$type<TrackMetadataStatus>().notNull(),
  failureReason: text('failure_reason'),
  sourceUrl: text('source_url'),
  routeVersion: integer('route_version').notNull(),
  raceTimeMs: integer('race_time_ms'),
  respawns: integer(),
  lengthM: integer('length_m'),
  topSpeedKmh: integer('top_speed_kmh'),
})

export const trackRoutePoints = sqliteTable(
  'track_route_points',
  {
    track: text()
      .notNull()
      .references(() => trackMetadata.track, { onDelete: 'cascade' }),
    seq: integer().notNull(),
    x: real().notNull(),
    y: real().notNull(),
    z: real().notNull(),
    distanceM: real('distance_m').notNull(),
    kind: text().$type<RoutePointKind>().notNull(),
  },
  t => [primaryKey({ columns: [t.track, t.seq] })]
)

export const sessions = sqliteTable('sessions', {
  ...metadata,
  name: text().notNull(),
  description: text(),
  date: integer({ mode: 'timestamp_ms' }),
  location: text(),
  status: text({ enum: ['confirmed', 'tentative', 'cancelled'] })
    .notNull()
    .$default(() => 'confirmed'),
  dateOptions: text('date_options', { mode: 'json' }).$type<number[]>(),
  dateVotingClosed: integer('date_voting_closed', { mode: 'boolean' })
    .notNull()
    .default(false),
})

export const sessionDateVotes = sqliteTable(
  'session_date_votes',
  {
    ...metadata,
    session: text()
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    user: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    dates: text({ mode: 'json' }).$type<number[]>().notNull(),
  },
  table => [uniqueIndex('session_date_vote').on(table.session, table.user)]
)

export const sessionSignups = sqliteTable('session_signups', {
  ...metadata,
  session: text()
    .notNull()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  user: text()
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  response: text({ enum: ['yes', 'no', 'maybe'] }).notNull(),
})

export const apiTokens = sqliteTable(
  'api_tokens',
  {
    ...metadata,
    user: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    expiresAt: integer('expires_at', { mode: 'timestamp_ms' }),
    lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
  },
  table => [
    uniqueIndex('active_api_token_name')
      .on(table.user, table.name)
      .where(sql`${table.deletedAt} IS NULL`),
  ]
)

export const webhookCaptures = sqliteTable('webhook_captures', {
  ...metadata,
  gameId: text('game_id').notNull().unique(),
  user: text().references(() => users.id),
  session: text()
    .notNull()
    .references(() => sessions.id),
  totalPlayers: integer('total_players').notNull(),
  sourceGame: text('source_game').$type<Game>().notNull(),
  pluginName: text('plugin_name').notNull(),
  pluginVersion: text('plugin_version').notNull(),
  endedAt: integer('ended_at', { mode: 'timestamp_ms' }),
  publishedAt: integer('published_at', { mode: 'timestamp_ms' }),
})

export const webhookEvents = sqliteTable(
  'webhook_events',
  {
    ...metadata,
    eventId: text('event_id').notNull().unique(),
    capture: text()
      .notNull()
      .references(() => webhookCaptures.id, { onDelete: 'cascade' }),
    sequence: integer().notNull(),
    type: text().notNull(),
    occurredAt: integer('occurred_at', { mode: 'timestamp_ms' }).notNull(),
    rawPayload: text('raw_payload').notNull(),
  },
  table => [
    uniqueIndex('webhook_capture_sequence').on(table.capture, table.sequence),
  ]
)

export const timeEntries = sqliteTable(
  'time_entries',
  {
    ...metadata,
    user: text().references(() => users.id),
    track: text().references(() => tracks.id),
    session: text().references(() => sessions.id),
    webhookCapture: text('webhook_capture')
      .unique()
      .references(() => webhookCaptures.id),
    chugDurationMs: integer('chug_duration_ms'),
    duration: integer('duration_ms'),
    status: text({ enum: entryStatuses }).notNull().default('completed'),
    tieBreaker: integer('tie_breaker', { mode: 'boolean' })
      .notNull()
      .default(false),
    amount: integer('amount_l').notNull().default(0.5),
    comment: text(),
  },
  table => [
    uniqueIndex('session_track_user_tie_breaker')
      .on(table.session, table.track, table.user)
      .where(sql`${table.tieBreaker} = 1`),
    check(
      'time_entry_status',
      sql`${table.status} IN ('planned', 'in_progress', 'draft', 'completed', 'cancelled')`
    ),
  ]
)

export const matches = sqliteTable('matches', {
  ...metadata,
  webhookCapture: text('webhook_capture')
    .unique()
    .references(() => webhookCaptures.id),
  user1DurationMs: integer('user1_duration_ms'),
  user2DurationMs: integer('user2_duration_ms'),
  user1ChugDurationMs: integer('user1_chug_duration_ms'),
  user2ChugDurationMs: integer('user2_chug_duration_ms'),
  user1: text().references(() => users.id),
  user2: text().references(() => users.id),
  track: text().references(() => tracks.id),
  session: text().references(() => sessions.id),
  winner: text().references(() => users.id),
  duration: integer('duration_ms'),
  stage: text().$type<MatchStage>(),
  comment: text(),
  status: text({ enum: entryStatuses })
    .notNull()
    .$default(() => 'planned'),
})

export const tournaments = sqliteTable(
  'tournaments',
  {
    ...metadata,
    session: text()
      .notNull()
      .references(() => sessions.id),
    groupsCount: integer('groups_count').notNull().default(1),
    advancementCount: integer('advancement_count').notNull().default(2),
    eliminationType: text('elimination_type', { enum: ['single', 'double'] })
      .notNull()
      .default('single'),
    status: text().$type<TournamentStatus>().notNull().default('started'),
    owner: text().references(() => users.id),
    previewVisibility: text('preview_visibility', { enum: previewVisibilities })
      .notNull()
      .default('visible'),
    tieBreakerTrack: text('tie_breaker_track').references(() => tracks.id),
    frozenAt: integer('frozen_at', { mode: 'timestamp_ms' }),
    notReadyReason: text('not_ready_reason'),
  },
  table => [
    uniqueIndex('active_session_tournament')
      .on(table.session)
      .where(sql`${table.deletedAt} IS NULL`),
  ]
)

export const tournamentStages = sqliteTable(
  'tournament_stages',
  {
    ...metadata,
    tournament: text()
      .notNull()
      .references(() => tournaments.id),
    stage: text().$type<MatchStage>().notNull(),
    tracks: text({ mode: 'json' }).$type<string[]>().notNull(),
  },
  table => [uniqueIndex('tournament_stage').on(table.tournament, table.stage)]
)
export const tournamentGroups = sqliteTable(
  'tournament_groups',
  {
    ...metadata,
    tournament: text()
      .notNull()
      .references(() => tournaments.id),
    name: text().notNull(),
    position: integer().notNull().default(0),
  },
  table => [
    uniqueIndex('tournament_group_position').on(
      table.tournament,
      table.position
    ),
    uniqueIndex('tournament_group_owner').on(table.tournament, table.id),
  ]
)
export const tournamentPlayers = sqliteTable(
  'tournament_players',
  {
    ...metadata,
    tournament: text()
      .notNull()
      .references(() => tournaments.id),
    user: text()
      .notNull()
      .references(() => users.id),
    groupId: text('group_id'),
    publishedRank: integer('published_rank'),
    admission: integer().notNull(),
    rating: integer().notNull(),
    globalRank: integer('global_rank'),
  },
  table => [
    uniqueIndex('tournament_participant').on(table.tournament, table.user),
    check(
      'tournament_player_group',
      sql`${table.groupId} IS NOT NULL OR ${table.publishedRank} IS NOT NULL`
    ),
    check(
      'tournament_published_rank',
      sql`${table.publishedRank} IS NULL OR (typeof(${table.publishedRank}) = 'integer' AND ${table.publishedRank} > 0)`
    ),
    foreignKey({
      columns: [table.tournament, table.groupId],
      foreignColumns: [tournamentGroups.tournament, tournamentGroups.id],
    }),
  ]
)
export const tournamentMatches = sqliteTable(
  'tournament_matches',
  {
    ...metadata,
    tournament: text()
      .notNull()
      .references(() => tournaments.id),
    matchId: text('match_id')
      .notNull()
      .references(() => matches.id),
    groupId: text('group_id'),
    bracket: text().$type<'group' | 'upper' | 'lower' | 'final'>().notNull(),
    round: integer().notNull(),
    order: integer().notNull(),
  },
  table => [
    uniqueIndex('tournament_match_record').on(table.matchId),
    uniqueIndex('tournament_match_order')
      .on(table.tournament, table.order)
      .where(sql`${table.deletedAt} IS NULL`),
    foreignKey({
      columns: [table.tournament, table.groupId],
      foreignColumns: [tournamentGroups.tournament, tournamentGroups.id],
    }),
    check(
      'tournament_match_bracket',
      sql`${table.bracket} IN ('group', 'upper', 'lower', 'final')`
    ),
  ]
)

export const tournamentMatchSlots = sqliteTable(
  'tournament_match_slots',
  {
    ...metadata,
    tournamentMatch: text('tournament_match')
      .notNull()
      .references(() => tournamentMatches.id),
    position: integer().$type<1 | 2>().notNull(),
    kind: text().$type<Slot['kind']>().notNull(),
    slotHolderId: text('slot_holder_id').notNull(),
    rank: integer(),
    overrideUser: text('override_user').references(() => users.id),
  },
  table => [
    uniqueIndex('tournament_match_slot_position').on(
      table.tournamentMatch,
      table.position
    ),
    index('tournament_slot_holder').on(table.kind, table.slotHolderId),
    check('tournament_slot_position', sql`${table.position} IN (1, 2)`),
    check(
      'tournament_slot_kind',
      sql`${table.kind} IN ('player', 'group_rank', 'match_winner', 'match_loser')`
    ),
    check(
      'tournament_slot_rank',
      sql`(${table.kind} = 'group_rank' AND ${table.rank} IS NOT NULL AND ${table.rank} > 0) OR (${table.kind} != 'group_rank' AND ${table.rank} IS NULL)`
    ),
  ]
)
