import type { ServerToClientEvents } from '@common/models/socket.io'
import type { TournamentDetails } from '@common/models/tournament'
import { afterAll, afterEach, mock, setSystemTime } from 'bun:test'
import assert from 'node:assert/strict'
import type { TypedSocket } from '../backend/src/server'

process.env.SECRET = 'test-secret'
process.env.DATABASE_PATH = ':memory:'

const { database } = await import('../backend/database/database')
const { default: TournamentSecurity } =
  await import('../backend/src/managers/tournament/tournament.security')
export const tournamentSockets = new Set<TypedSocket>()
export const broadcastTournaments = mock(
  (details: TournamentDetails[], actor: string | null = null) => {
    for (const socket of tournamentSockets)
      TournamentSecurity.emit(socket, details, actor)
  }
)
export const notifyRecycleBin = mock<(except?: TypedSocket) => Promise<void>>()
export const apiTokenSockets = new Set<TypedSocket>()
const pendingApiTokenEmits: Promise<void>[] = []
export const flushApiTokens = () => Promise.all(pendingApiTokenEmits.splice(0))
export const broadcastApiTokens = mock(
  (owner?: string, revokedByAdmin?: string) => {
    for (const socket of apiTokenSockets)
      pendingApiTokenEmits.push(
        ApiTokenManager.emit(socket, owner, revokedByAdmin)
      )
  }
)
export const broadcast =
  mock<(event: keyof ServerToClientEvents, payload: unknown) => void>()
export function latest<E extends keyof ServerToClientEvents>(event: E) {
  const call = broadcast.mock.calls.findLast(([key]) => key === event)
  assert(call, `No ${event} broadcast`)
  return call[1] as Parameters<ServerToClientEvents[E]>[0]
}

mock.module('../backend/src/server', () => ({
  broadcast,
  broadcastTournaments,
  notifyRecycleBin,
  broadcastApiTokens,
}))
const { default: ApiTokenManager } =
  await import('../backend/src/managers/apiToken.manager')

export async function startMinimaps() {
  const { default: Minimaps } =
    await import('../backend/src/managers/minimap/minimap.manager')
  Minimaps.start()
}

afterEach(async () => {
  await flushApiTokens()
  apiTokenSockets.clear()
  tournamentSockets.clear()
  setSystemTime()
  mock.clearAllMocks()
})

afterAll(() => {
  mock.restore()
  database.close()
})
