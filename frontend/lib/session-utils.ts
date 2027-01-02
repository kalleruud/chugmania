import type { useConnection } from '@/contexts/ConnectionContext'
import type { SessionResponse } from '@backend/database/schema'
import loc from '@common/locale/locales'
import type { EditSessionRequest } from '@common/models/session'
import { toast } from 'sonner'

type SessionEdit = Omit<EditSessionRequest, 'id'>

export function editSession(
  socket: ReturnType<typeof useConnection>['socket'],
  id: string,
  edit: SessionEdit,
  messages: Parameters<typeof toast.promise>[1]
) {
  if (!socket.connected) return toast.error(loc.no.broadcast.offline)
  socket.timeout(10_000)
  const request = socket
    .emitWithAck('edit_session', { id, ...edit })
    .then(r => {
      if (!r.success) throw new Error(r.message)
    })
  return toast.promise(request, messages)
}

export async function updateSignup(
  socket: ReturnType<typeof useConnection>['socket'],
  session: string,
  user: string,
  response: SessionResponse
) {
  socket.timeout(10_000)
  const result = await socket.emitWithAck('rsvp_session', {
    session,
    user,
    response,
  })
  if (!result.success) throw new Error(result.message)
  return response
}
