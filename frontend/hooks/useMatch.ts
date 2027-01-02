import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import type { ErrorResponse, SuccessResponse } from '@common/models/socket.io'
import { useState } from 'react'
import { toast } from 'sonner'

export function useMatch(match: Match) {
  const [pending, setPending] = useState(false)
  const { socket, isConnected } = useConnection()
  const { isLoggedIn, loggedInUser } = useAuth()
  const canSetResult =
    isLoggedIn &&
    loggedInUser.role !== 'user' &&
    !match.tournament?.readOnly &&
    !!match.user1 &&
    !!match.user2

  const actionsDisabled = pending || !isConnected
  function submit(
    action: () => Promise<SuccessResponse | ErrorResponse>,
    messages: Parameters<typeof toast.promise>[1]
  ) {
    if (!canSetResult || actionsDisabled) return
    setPending(true)
    socket.timeout(10_000)
    toast.promise(
      action()
        .then(r => {
          if (!r.success) throw new Error(r.message)
        })
        .finally(() => setPending(false)),
      messages
    )
  }

  function chooseWinner(userId: string) {
    submit(
      () =>
        socket.emitWithAck('edit_match', {
          id: match.id,
          winner: userId,
          status: 'completed',
        }),
      loc.no.match.toast.update
    )
  }
  function swapSeats() {
    submit(
      () => socket.emitWithAck('swap_match_seats', { id: match.id }),
      loc.no.match.toast.swap
    )
  }
  return { canSetResult, actionsDisabled, chooseWinner, swapSeats }
}
