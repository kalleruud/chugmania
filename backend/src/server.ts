import type {
  ClientToServerEvents,
  ErrorResponse,
  EventReq,
  EventRes,
  InterServerEvents,
  ServerToClientEvents,
  SocketData,
} from '@common/models/socket.io'
import type { TournamentDetails } from '@common/models/tournament'
import express from 'express'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import path from 'node:path'
import { Server, Socket } from 'socket.io'
import { createPreviewRouter } from './endpoints/preview'
import { createWebhookRouter } from './endpoints/webhook'
import ActiveEntryManager from './managers/activeEntry.manager'
import AdminManager from './managers/admin.manager'
import ApiManager from './managers/api.manager'
import AuthManager from './managers/auth.manager'
import ChugTimeManager from './managers/chugtime.manager'
import MatchManager from './managers/match.manager'
import MinimapManager from './managers/minimap/minimap.manager'
import RatingManager from './managers/rating.manager'
import SessionManager from './managers/session.manager'
import SessionScheduler from './managers/session.scheduler'
import TimeEntryManager from './managers/timeEntry.manager'
import TournamentManager from './managers/tournament/tournament.manager'
import TournamentSecurity from './managers/tournament/tournament.security'
import TrackImportManager from './managers/track-import.manager'
import TrackManager from './managers/track.manager'
import UserManager from './managers/user.manager'
import WebhookManager from './managers/webhook.manager'

const isProduction = process.env.NODE_ENV === 'production'
const PORT = process.env.PORT ? Number.parseInt(process.env.PORT) : 6996
const ORIGIN = new URL(process.env.ORIGIN ?? `http://localhost:${PORT}`)

const app = express()
const server = createServer(app)

const io = new Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>(server, {
  cors: {
    origin: [ORIGIN.toString()],
    credentials: true,
  },
})

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>

type ProtectedServerEvent = Exclude<
  keyof ServerToClientEvents,
  'user_data' | 'all_tournaments' | 'registration_available'
>

async function emitData(socket: TypedSocket) {
  const [users, tracks, sessions, timeEntries, matches] = await Promise.all([
    UserManager.getAllUsers(),
    TrackManager.getAllTracks(),
    SessionManager.getAllSessions(),
    TimeEntryManager.getAllTimeEntries(),
    MatchManager.getAllMatches(),
  ])
  socket.emit('all_users', users)
  socket.emit('all_tracks', tracks)
  socket.emit('all_sessions', sessions)
  socket.emit('all_time_entries', timeEntries)
  socket.emit('all_matches', matches)
  socket.emit('all_rankings', RatingManager.onGetRatings())
  socket.emit('all_chug_times', await ChugTimeManager.getChugTimes())
  socket.emit('active_entry_overrides', ActiveEntryManager.getOverrides())
  TournamentSecurity.emit(socket, TournamentManager.getAllTournaments())
}

export function broadcast<Ev extends ProtectedServerEvent>(
  ev: Ev,
  ...args: Parameters<ServerToClientEvents[Ev]>
) {
  io.sockets.sockets.forEach(socket => {
    if (socket.data.userId) {
      socket.emit(ev, ...args)
    }
  })
  void notifyRecycleBin()
}

export async function notifyRecycleBin(except?: TypedSocket) {
  if (!AdminManager.recycleBinChanged()) return
  for (const socket of io.sockets.sockets.values()) {
    if (socket === except || !socket.data.userId) continue
    const isAdmin = await AuthManager.checkAuth(socket, ['admin']).then(
      () => true,
      () => false
    )
    if (isAdmin) socket.emit('recycle_bin_changed')
  }
}

// Tournament visibility depends on the recipient's current role and ownership,
// so each socket needs its own projection instead of a shared broadcast payload.
export function broadcastTournaments(
  details: TournamentDetails[],
  actor: string | null = null
): void {
  io.sockets.sockets.forEach(socket => {
    if (socket.data.userId) TournamentSecurity.emit(socket, details, actor)
  })
  void notifyRecycleBin()
}

app.use(createWebhookRouter())

app.get('/api/sessions/calendar.ics', (req, res) =>
  ApiManager.onGetCalendar(ORIGIN, req, res)
)

app.get('/api/ping', (_req, res) => {
  const pong = 'pong'
  console.log(`Received ping, responding with '${pong}'`)
  res.send(pong)
})

if (!isProduction) {
  await UserManager.ensureDevAdmin()
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({ server: { middlewareMode: true } })
  app.use(
    createPreviewRouter(ORIGIN, async url =>
      vite.transformIndexHtml(url, await readFile('index.html', 'utf8'))
    )
  )
  app.use(vite.middlewares)
  server.on('close', () => void vite.close())
} else {
  const template = readFile(path.resolve('dist/index.html'), 'utf8')
  app.use(express.static('dist', { index: false }))
  app.use(createPreviewRouter(ORIGIN, () => template))
}

AdminManager.recycleBinChanged()

server.listen(PORT, () => {
  console.log(`Hosted at ${ORIGIN.toString()}`)
  Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth)/.test(name))
    .flatMap(([, nets]) => nets ?? [])
    .filter(net => net.family === 'IPv4' && !net.internal)
    .forEach(net => console.log(`Network: http://${net.address}:${PORT}/`))
})

type ApplicationEvent = keyof ClientToServerEvents
type Handler<E extends ApplicationEvent> = (
  socket: TypedSocket,
  request: EventReq<E>
) => EventRes<E> | Promise<EventRes<E>>
const handlers: { [E in ApplicationEvent]: Handler<E> } = {
  login: AuthManager.onLogin,
  register: UserManager.onRegister,
  get_user_data: AuthManager.refreshToken,
  edit_user: UserManager.onEditUser,
  delete_user: UserManager.onDeleteUser,
  post_time_entry: TimeEntryManager.onPostTimeEntry,
  edit_time_entry: TimeEntryManager.onEditTimeEntry,
  create_session: SessionManager.onCreateSession,
  edit_session: SessionManager.onEditSession,
  rsvp_session: SessionManager.onRsvpSession,
  delete_session_signup: SessionManager.onDeleteSessionSignup,
  vote_session_date: SessionManager.onVoteSessionDate,
  delete_session: SessionManager.onDeleteSession,
  create_tournament: TournamentManager.onCreate,
  update_tournament: TournamentManager.onUpdate,
  start_tournament: TournamentManager.onStart,
  get_tournament: TournamentManager.onGet,
  rename_tournament_group: TournamentManager.onRenameGroup,
  delete_tournament: TournamentManager.onDelete,
  create_match: MatchManager.onCreateMatch,
  edit_match: MatchManager.onEditMatch,
  delete_match: MatchManager.onDeleteMatch,
  swap_match_seats: MatchManager.onSwapMatchSeats,
  set_active_entry: ActiveEntryManager.onSetActiveEntry,
  import_track: TrackImportManager.onImportTrack,
  get_track_sectors: WebhookManager.onGetTrackSectors,
  edit_track: TrackManager.onEditTrack,
  delete_track: TrackManager.onDeleteTrack,
  get_recycle_record: AdminManager.onGetRecycleRecord,
  get_recycle_bin: AdminManager.onGetRecycleBin,
  mutate_recycle_bin: AdminManager.onMutateRecycleBin,
  import_csv: AdminManager.onImportCsv,
  export_csv: AdminManager.onExportCsv,
}

io.on('connect', s => Connect(s))

// Initialize session scheduler when server starts
await SessionScheduler.start()

// Calculate ratings
TournamentManager.reconcileAll()
RatingManager.recalculate()

MinimapManager.start()

async function Connect(s: TypedSocket) {
  console.debug(new Date().toISOString(), s.id, 'Connected')

  const auth = await AuthManager.refreshToken(s)
  s.emit('registration_available', process.env.ALLOW_SIGNUPS === 'true')
  s.emit('user_data', auth)
  if (auth.success) {
    await emitData(s)
  }

  s.on('disconnect', () =>
    console.debug(new Date().toISOString(), s.id, 'Disconnected')
  )

  for (const event of Object.keys(handlers) as ApplicationEvent[]) {
    if (event === 'get_user_data') {
      s.on(event, callback =>
        acknowledge<EventRes<'get_user_data'>>(
          () => handlers[event](s, undefined),
          callback
        )
      )
    } else {
      setup(s, event, handlers)
    }
  }
}

type SocketCallback<Ev extends keyof ClientToServerEvents> = (
  response: EventRes<Ev> | ErrorResponse
) => void

function setup<Ev extends Exclude<ApplicationEvent, 'get_user_data'>>(
  s: TypedSocket,
  event: Ev,
  registry: Pick<typeof handlers, Ev>
) {
  ;(
    s as TypedSocket & {
      on: (
        event: Ev,
        listener: (r: EventReq<Ev>, callback: SocketCallback<Ev>) => void
      ) => void
    }
  ).on(event, (r, callback) =>
    acknowledge(() => registry[event](s, r), callback)
  )
}

async function acknowledge<T>(
  run: () => T | Promise<T>,
  callback: (response: T | ErrorResponse) => void
) {
  if (typeof callback !== 'function') return
  let response: T | ErrorResponse
  try {
    response = await run()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.warn(message)
    response = { success: false, message }
  }
  callback(response)
}
