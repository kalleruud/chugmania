// Registered first so failures while loading the other modules are logged.
import './utils/crash-log'

import type {
  ClientToServerEvents,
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
import { createCalendarRouter } from './endpoints/calendar'
import { createPreviewRouter } from './endpoints/preview'
import { createWebhookRouter } from './endpoints/webhook'
import AchievementManager from './managers/achievement.manager'
import ActiveEntryManager from './managers/activeEntry.manager'
import AdminManager from './managers/admin.manager'
import ApiTokenManager from './managers/apiToken.manager'
import AuthManager from './managers/auth.manager'
import BroadcastManager from './managers/broadcast.manager'
import ChugTimeManager from './managers/chugtime.manager'
import MatchManager from './managers/match.manager'
import MinimapManager from './managers/minimap/minimap.manager'
import RatingManager from './managers/rating.manager'
import ResultManager from './managers/result.manager'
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
let port = process.env.PORT ? Number.parseInt(process.env.PORT) : 6996
const REPOSITORY = process.env.GITHUB_REPOSITORY || 'kalleruud/chugmania'
const ORIGIN = new URL(process.env.ORIGIN ?? `http://localhost:${port}`)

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
  // Context takeover would keep a compressor per socket and ignore the threshold.
  perMessageDeflate: { threshold: 1024, serverNoContextTakeover: true },
})

export type TypedSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>

type ProtectedServerEvent = Exclude<
  keyof ServerToClientEvents,
  | 'user_data'
  | 'all_tournaments'
  | 'registration_available'
  | 'server_version'
  | 'api_tokens'
>

async function emitData(socket: TypedSocket) {
  const [users, tracks, sessions] = await Promise.all([
    UserManager.getAllUsers(),
    TrackManager.getAllTracks(),
    SessionManager.getAllSessions(),
  ])
  const results = ResultManager.load()
  socket.emit('all_users', users)
  socket.emit('all_tracks', tracks)
  socket.emit('all_sessions', sessions)
  socket.emit('all_time_entries', results.timeEntries)
  socket.emit('all_matches', results.matches)
  socket.emit('all_rankings', RatingManager.onGetRatings())
  socket.emit('all_achievements', AchievementManager.getAchievements())
  socket.emit('all_chug_times', ChugTimeManager.getChugTimes(results))
  socket.emit('active_entry_overrides', ActiveEntryManager.getOverrides())
  TournamentSecurity.emit(socket, results.tournaments)
  await ApiTokenManager.emit(socket)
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

// API tokens are visible only to their owner and to admins, so each socket
// gets its own projection instead of a shared broadcast payload.
export function broadcastApiTokens(
  owner?: string,
  revokedByAdmin?: string
): void {
  io.sockets.sockets.forEach(socket => {
    if (socket.data.userId)
      void ApiTokenManager.emit(socket, owner, revokedByAdmin)
  })
}

app.use(createWebhookRouter())
app.use(createCalendarRouter(ORIGIN))

app.get('/api/ping', (_req, res) => {
  const pong = 'pong'
  console.log(`Received ping, responding with '${pong}'`)
  res.send(pong)
})

if (!isProduction) {
  await UserManager.ensureDevAdmin()
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    server: { middlewareMode: true, ws: { server } },
  })
  app.use(
    createPreviewRouter(ORIGIN, async url =>
      vite.transformIndexHtml(url, await readFile('index.html', 'utf8'))
    )
  )
  app.use(vite.middlewares)
  server.on('close', () => void vite.close())
} else {
  const template = await readFile(path.resolve('dist/index.html'), 'utf8')
  app.use(express.static('dist', { index: false }))
  app.use(createPreviewRouter(ORIGIN, () => Promise.resolve(template)))
}

AdminManager.recycleBinChanged()

io.on('connect', s => Connect(s))

// Initialize session scheduler when server starts
await SessionScheduler.start()

// Calculate ratings
TournamentManager.reconcileAll()
RatingManager.recalculate()
AchievementManager.initialize()

MinimapManager.start()

server.on('error', (error: NodeJS.ErrnoException) => {
  if (isProduction || error.code !== 'EADDRINUSE') throw error
  ORIGIN.port = String(++port)
  server.listen(port)
})

server.listen(port, () => {
  console.log(`Hosted at ${ORIGIN.toString()}`)
  Object.entries(networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth)/.test(name))
    .flatMap(([, nets]) => nets ?? [])
    .filter(net => net.family === 'IPv4' && !net.internal)
    .forEach(net => console.log(`Network: http://${net.address}:${port}/`))
})

async function Connect(s: TypedSocket) {
  console.debug(new Date().toISOString(), s.id, 'Connected')

  const version = process.env.VITE_VERSION
  if (version) s.emit('server_version', version, REPOSITORY)

  const auth = await AuthManager.refreshToken(s)
  s.emit('registration_available', process.env.ALLOW_SIGNUPS === 'true')
  s.emit('user_data', auth)
  if (auth.success) {
    await emitData(s)
  }

  s.on('disconnect', () =>
    console.debug(new Date().toISOString(), s.id, 'Disconnected')
  )

  setup(s, 'login', AuthManager.onLogin)
  setup(s, 'register', UserManager.onRegister)

  setup(s, 'get_user_data', AuthManager.refreshToken)
  setup(s, 'edit_user', UserManager.onEditUser)
  setup(s, 'delete_user', UserManager.onDeleteUser)
  setup(s, 'merge_users', UserManager.onMergeUsers)

  setup(s, 'post_time_entry', TimeEntryManager.onPostTimeEntry)
  setup(s, 'edit_time_entry', TimeEntryManager.onEditTimeEntry)

  setup(s, 'create_session', SessionManager.onCreateSession)
  setup(s, 'edit_session', SessionManager.onEditSession)
  setup(s, 'rsvp_session', SessionManager.onRsvpSession)
  setup(s, 'delete_session_signup', SessionManager.onDeleteSessionSignup)
  setup(s, 'vote_session_date', SessionManager.onVoteSessionDate)
  setup(s, 'delete_session', SessionManager.onDeleteSession)

  setup(s, 'create_tournament', TournamentManager.onCreate)
  setup(s, 'preview_tournament', TournamentManager.onPreview)
  setup(s, 'update_tournament', TournamentManager.onUpdate)
  setup(s, 'start_tournament', TournamentManager.onStart)
  setup(s, 'get_tournament', TournamentManager.onGet)
  setup(s, 'rename_tournament_group', TournamentManager.onRenameGroup)
  setup(s, 'delete_tournament', TournamentManager.onDelete)
  setup(s, 'create_match', MatchManager.onCreateMatch)
  setup(s, 'edit_match', MatchManager.onEditMatch)
  setup(s, 'delete_match', MatchManager.onDeleteMatch)
  setup(s, 'swap_match_seats', MatchManager.onSwapMatchSeats)
  setup(s, 'set_active_entry', ActiveEntryManager.onSetActiveEntry)

  setup(s, 'import_track', TrackImportManager.onImportTrack)
  setup(s, 'edit_track', TrackManager.onEditTrack)
  setup(s, 'delete_track', TrackManager.onDeleteTrack)
  setup(s, 'get_match_broadcast', BroadcastManager.onGetMatchBroadcast)
  setup(s, 'get_track_sectors', WebhookManager.onGetTrackSectors)
  setup(s, 'create_api_token', ApiTokenManager.onCreateApiToken)
  setup(s, 'revoke_api_token', ApiTokenManager.onRevokeApiToken)
  setup(s, 'reveal_api_token', ApiTokenManager.onRevealApiToken)
  setup(s, 'get_calendar_url', ApiTokenManager.onGetCalendarUrl)

  setup(s, 'get_recycle_record', AdminManager.onGetRecycleRecord)
  setup(s, 'get_recycle_bin', AdminManager.onGetRecycleBin)
  setup(s, 'mutate_recycle_bin', AdminManager.onMutateRecycleBin)
  setup(s, 'import_csv', AdminManager.onImportCsv)
  setup(s, 'export_csv', AdminManager.onExportCsv)
}

type SocketCallback<Ev extends keyof ClientToServerEvents> = (
  response: EventRes<Ev>
) => void

function setup<Ev extends keyof ClientToServerEvents>(
  s: TypedSocket,
  event: Ev,
  handler: (
    s: TypedSocket,
    r: EventReq<Ev>
  ) => EventRes<Ev> | Promise<EventRes<Ev>>
) {
  ;(
    s as TypedSocket & {
      on: (
        event: Ev,
        listener: (r: EventReq<Ev>, callback?: SocketCallback<Ev>) => void
      ) => void
    }
  ).on(event, (r, callback) => {
    const ack = typeof r === 'function' ? r : callback
    return Promise.resolve(handler(s, r))
      .then(ack)
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : String(e)
        console.warn(message)
        ack?.({ success: false, message })
      })
  })
}
