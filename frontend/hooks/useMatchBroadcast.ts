import type { MatchBroadcast } from '@common/models/broadcast'
import type { Match } from '@common/models/match'
import { useBroadcast, type BroadcastRequest } from './useBroadcast'

const requestMatch: BroadcastRequest<MatchBroadcast> = (socket, id) =>
  socket.emitWithAck('get_match_broadcast', { id })

export function useMatchBroadcast(match: Match) {
  return useBroadcast(match, requestMatch)
}
