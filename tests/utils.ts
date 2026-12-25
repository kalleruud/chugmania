import loc from '@common/locale/locales'
import type { EntryRef } from '@common/models/activeEntry'
import type { CsvTable } from '@common/models/importCsv'
import type {
  CreateMatch,
  EditMatchRequest,
  MatchStage,
} from '@common/models/match'
import type { RecycleRequest } from '@common/models/recycleBin'
import type {
  EditSessionRequest,
  RsvpSessionRequest,
} from '@common/models/session'
import type { ErrorResponse, SuccessResponse } from '@common/models/socket.io'
import type {
  CreateTimeEntry,
  EditTimeEntryRequest,
} from '@common/models/timeEntry'
import type {
  TournamentConfig,
  TournamentDetails,
} from '@common/models/tournament'
import type { CreateTrack } from '@common/models/track'
import type { EditUserRequest, UserInfo } from '@common/models/user'
import { getTournamentStages } from '@common/utils/tournament'
import { tryCatchAsync } from '@common/utils/try-catch'
import { expect, mock } from 'bun:test'
import assert from 'node:assert/strict'
import ActiveEntryManager from '../backend/src/managers/activeEntry.manager'
import AdminManager from '../backend/src/managers/admin.manager'
import ApiTokenManager from '../backend/src/managers/apiToken.manager'
import AuthManager from '../backend/src/managers/auth.manager'
import MatchManager from '../backend/src/managers/match.manager'
import SessionManager from '../backend/src/managers/session.manager'
import TimeEntryManager from '../backend/src/managers/timeEntry.manager'
import TournamentManager from '../backend/src/managers/tournament/tournament.manager'
import TrackManager from '../backend/src/managers/track.manager'
import UserManager from '../backend/src/managers/user.manager'
import type { TypedSocket } from '../backend/src/server'
import CsvParser from '../backend/src/utils/csv-parser'
import { broadcastTournaments, latest } from './setup'

export const denied = {
  message: loc.no.error.messages.insufficient_permissions,
}
const PASSWORD = 'test-password'

export async function register(
  socket: TypedSocket,
  firstName: string,
  role?: UserInfo['role']
) {
  const email = firstName + '@example.test'
  await UserManager.onRegister(socket, {
    type: 'RegisterRequest',
    firstName,
    lastName: '',
    shortName: firstName,
    role,
    email,
    password: PASSWORD,
  }).then(assertResponse)
  const user = latest('all_users').find(u => u.email === email)
  assert(user)
  return user
}

let root: Promise<UserInfo> | undefined
export async function adminSocket() {
  root ??= register(createTestSocket('bootstrap'), 'test-owner')
  return login(await root)
}

export async function createUser(
  name: string,
  role: UserInfo['role'] = 'user'
) {
  return register(await adminSocket(), name, role)
}

export async function createUsers(names: string[]) {
  const socket = await adminSocket()
  const users = []
  for (const name of names) users.push(await register(socket, name, 'user'))
  return users
}

export function createTestSocket(
  id: string,
  auth: Record<string, unknown> = {}
) {
  const emit = mock<(...args: unknown[]) => void>()
  return {
    id,
    handshake: { auth },
    data: {},
    emit,
  } as unknown as TypedSocket & {
    emit: typeof emit
  }
}

export async function login(user: Pick<UserInfo, 'email'>) {
  const socket = createTestSocket(Bun.randomUUIDv7())
  const response = await AuthManager.onLogin(socket, {
    type: 'LoginRequest',
    email: user.email,
    password: PASSWORD,
  })
  assert(response.success)
  socket.handshake.auth.token = response.token
  return socket
}

export async function loginAs(name: string, role?: UserInfo['role']) {
  return login(await createUser(name, role))
}

export async function listen(user: UserInfo, sockets: Set<TypedSocket>) {
  const socket = await login(user)
  assertResponse(await AuthManager.refreshToken(socket))
  sockets.add(socket)
  return { socket, emit: socket.emit, user }
}

export async function importRows(
  table: CsvTable,
  rows: Record<string, unknown>[]
) {
  const content = CsvParser.toCsv(rows)
  assert(content)
  const result = await AdminManager.onImportCsv(await adminSocket(), {
    table,
    content,
  })
  assertResponse(result)
  assert.equal(result.created + result.updated, rows.length)
}

export async function waitForMinimap(id: string, timeout = 10000) {
  const admin = await adminSocket()
  const deadline = performance.now() + timeout
  while (performance.now() < deadline) {
    const { data, error } = await tryCatchAsync(
      AdminManager.onExportCsv(admin, { table: 'trackMetadata' })
    )
    if (error && error.message !== loc.no.error.messages.missing_data)
      throw error
    if (data) {
      assertResponse(data)
      const rows = await CsvParser.toObjects(data.csv)
      const track = latest('all_tracks').find(t => t.id === id)
      const minimap = rows.find(row => row.track === id)
      if (
        track &&
        minimap &&
        (track.metadata || minimap.status === 'unavailable')
      )
        return { minimap, track }
    }
    await Bun.sleep(100)
  }
  throw new Error('No minimap result for ' + id)
}

export async function createTracks(
  count = 1,
  fields: Partial<CreateTrack> = {}
) {
  const rows = Array.from({ length: count }, (_, i) => ({
    id: Bun.randomUUIDv7(),
    name: `Test ${i + 1}`,
    game: 'turbo',
    level: 'custom',
    environment: 'Stadium',
    ...fields,
  }))
  await importRows('tracks', rows)
  return rows.map(({ id }) => {
    const track = latest('all_tracks').find(t => t.id === id)
    assert(track)
    return track
  })
}

export async function createToken(
  socket: TypedSocket,
  name = 'Plugin',
  expiresAt?: number
) {
  const result = await ApiTokenManager.onCreateApiToken(socket, {
    type: 'CreateApiTokenRequest',
    name,
    expiresAt,
  })
  assertResponse(result)
  return result
}

export function revokeToken(socket: TypedSocket, id: string) {
  return ApiTokenManager.onRevokeApiToken(socket, {
    type: 'ApiTokenRequest',
    id,
  }).then(assertResponse)
}

export function deleteTrack(socket: TypedSocket, id: string) {
  return TrackManager.onDeleteTrack(socket, {
    type: 'DeleteTrackRequest',
    id,
  }).then(assertResponse)
}

export function mergeUsers(
  socket: TypedSocket,
  source: string,
  target: string
) {
  return UserManager.onMergeUsers(socket, {
    type: 'MergeUsersRequest',
    source,
    target,
  }).then(assertResponse)
}

export function editUser(
  socket: TypedSocket,
  fields: Omit<EditUserRequest, 'type'>
) {
  return UserManager.onEditUser(socket, {
    type: 'EditUserRequest',
    ...fields,
  }).then(assertResponse)
}

export function deleteUser(socket: TypedSocket, id: string) {
  return UserManager.onDeleteUser(socket, {
    type: 'DeleteUserRequest',
    id,
  }).then(assertResponse)
}

export function mutateBin(
  socket: TypedSocket,
  action: RecycleRequest['action'],
  table: RecycleRequest['table'],
  id: string
) {
  return AdminManager.onMutateRecycleBin(socket, { table, id, action }).then(
    assertResponse
  )
}

export function postLap(socket: TypedSocket, fields: CreateTimeEntry) {
  return TimeEntryManager.onPostTimeEntry(socket, {
    type: 'CreateTimeEntryRequest',
    ...fields,
  }).then(assertResponse)
}

export function editLap(
  socket: TypedSocket,
  fields: Omit<EditTimeEntryRequest, 'type'>
) {
  return TimeEntryManager.onEditTimeEntry(socket, {
    type: 'EditTimeEntryRequest',
    ...fields,
  }).then(assertResponse)
}

export async function createSession(
  socket: TypedSocket,
  players: { id: string; response?: RsvpSessionRequest['response'] }[] = [],
  date = new Date(0)
): Promise<string> {
  const id = Bun.randomUUIDv7()

  await SessionManager.onCreateSession(socket, {
    type: 'CreateSessionRequest',
    id,
    name: 'Test Cup',
    date,
  }).then(assertResponse)

  for (const player of players)
    await rsvp(socket, id, player.id, player.response)
  return id
}

export function rsvp(
  socket: TypedSocket,
  session: string,
  user: string,
  response: RsvpSessionRequest['response'] = 'yes'
) {
  return SessionManager.onRsvpSession(socket, {
    type: 'RsvpSessionRequest',
    session,
    user,
    response,
  }).then(assertResponse)
}

export function editSession(
  socket: TypedSocket,
  fields: Omit<EditSessionRequest, 'type'>
) {
  return SessionManager.onEditSession(socket, {
    type: 'EditSessionRequest',
    ...fields,
  }).then(assertResponse)
}

export async function createPoll(socket: TypedSocket, dateOptions: number[]) {
  const id = await createSession(socket)
  await editSession(socket, {
    id,
    status: 'tentative',
    date: null,
    dateOptions,
    dateVotingClosed: false,
  })
  return id
}

export function vote(socket: TypedSocket, session: string, dates: number[]) {
  return SessionManager.onVoteSessionDate(socket, {
    type: 'VoteSessionDateRequest',
    session,
    dates,
  }).then(assertResponse)
}

export function assertResponse(
  r: SuccessResponse | ErrorResponse
): asserts r is SuccessResponse {
  assert(r.success, r.success ? 'CRITICAL ERROR' : r.message)
}

export async function getCup(socket: TypedSocket, session: string) {
  const result = await TournamentManager.onGet(socket, { session })
  assertResponse(result)
  assert(result.details, 'Missing tournament for ' + session)
  return result.details
}

export async function draftCup(
  socket: TypedSocket,
  session: string,
  {
    uid,
    groupTrack,
    ...options
  }: Partial<
    Pick<
      TournamentConfig,
      'groupsCount' | 'advancementCount' | 'eliminationType'
    >
  > & { uid?: string; groupTrack?: string } = {}
) {
  const created = await TournamentManager.onCreate(socket, { session })
  assertResponse(created)
  assert(created.details?.configKey)
  const [track] = await createTracks(1, { uid })
  const config: TournamentConfig = {
    ...created.details.config,
    stageTracks: {},
    tieBreakerTrack: track.id,
    ...options,
  }
  for (const stage of getTournamentStages(
    config,
    created.details.participants.length
  ))
    config.stageTracks[stage] = [
      stage === 'group' ? (groupTrack ?? track.id) : track.id,
    ]
  const saved = await TournamentManager.onUpdate(socket, {
    config,
    configKey: created.details.configKey,
  })
  assertResponse(saved)
  assert(saved.details?.previewKey)
  return saved.details
}

export async function startCup(
  socket: TypedSocket,
  { config, previewKey }: TournamentDetails
) {
  assert(previewKey)
  const started = await TournamentManager.onStart(socket, {
    session: config.session,
    previewKey,
  })
  assertResponse(started)
  assert(started.details)
  return started.details
}

export async function cup(
  prefix: string,
  count = 4,
  options?: Parameters<typeof draftCup>[2]
) {
  const players = (
    await createUsers(Array.from({ length: count }, (_, i) => `${prefix}${i}`))
  ).sort((a, b) => a.id.localeCompare(b.id))
  const socket = await adminSocket()
  const session = await createSession(socket, players)
  const draft = await draftCup(socket, session, options)
  await startCup(socket, draft)
  function state() {
    const current = broadcastTournaments.mock.lastCall?.[0].find(
      t => t.config.session === session
    )
    assert(current)
    return current
  }
  const round = (stage: MatchStage) =>
    state().matches.filter(m => m.stage === stage)
  const edit = (id: string, fields: Partial<CreateMatch>) =>
    editMatch(socket, { id, ...fields })
  async function play(stage: MatchStage, ...winners: string[]) {
    const fixtures = round(stage)
    expect(fixtures).toHaveLength(winners.length)
    for (const [i, winner] of winners.entries())
      await edit(fixtures[i].id, { winner, status: 'completed' })
  }
  function lap(
    user: string,
    result: Pick<EditTimeEntryRequest, 'duration' | 'status'>,
    actor = socket
  ) {
    const entry = state().tieBreakers.find(l => l.user === user)
    assert(entry)
    return editLap(actor, { id: entry.id, ...result })
  }
  return {
    state,
    round,
    edit,
    play,
    lap,
    socket,
    session,
    players,
    seededIds: players.map(p => p.id),
  }
}

export function editMatch(
  socket: TypedSocket,
  fields: Omit<EditMatchRequest, 'type'>
) {
  return MatchManager.onEditMatch(socket, {
    type: 'EditMatchRequest',
    ...fields,
  }).then(assertResponse)
}

export function pinEntry(
  socket: TypedSocket,
  session: string,
  entry: EntryRef | null
) {
  return ActiveEntryManager.onSetActiveEntry(socket, {
    type: 'SetActiveEntryRequest',
    session,
    entry,
  }).then(assertResponse)
}

export function swapSeats(socket: TypedSocket, id: string) {
  return MatchManager.onSwapMatchSeats(socket, {
    type: 'SwapMatchSeatsRequest',
    id,
  }).then(assertResponse)
}

export async function createMatch(
  socket: TypedSocket,
  session: string,
  fields: Partial<Omit<CreateMatch, 'comment' | 'session'>> = {}
) {
  const comment = Bun.randomUUIDv7()
  await MatchManager.onCreateMatch(socket, {
    type: 'CreateMatchRequest',
    session,
    status: 'planned',
    ...fields,
    comment,
  }).then(assertResponse)
  const match = latest('all_matches').find(m => m.comment === comment)
  assert(match)
  return match
}
