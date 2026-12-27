import type {
  EventReq,
  EventRes,
  ParsedRequest,
} from '@common/models/socket.io'
import { parseRequest, type requests } from '../models/requests'
import type { TypedSocket } from '../server'

export function validated<E extends keyof typeof requests>(
  event: E,
  handle: (
    socket: TypedSocket,
    request: ParsedRequest<E>
  ) => Promise<EventRes<E>>
) {
  return async (socket: TypedSocket, raw: EventReq<E>): Promise<EventRes<E>> =>
    handle(socket, parseRequest(event, raw))
}
