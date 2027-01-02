import { useAuth } from '@/contexts/AuthContext'
import { useConnection } from '@/contexts/ConnectionContext'
import { updateSignup } from '@/lib/session-utils'
import type { SessionResponse } from '@backend/database/schema'
import loc from '@common/locale/locales'
import { isDatePollOpen, type SessionWithSignups } from '@common/models/session'
import { isPast } from '@common/utils/date'
import { useState } from 'react'
import { toast } from 'sonner'

export function useRsvp(session: SessionWithSignups | undefined) {
  const { loggedInUser, isLoggedIn, isLoading } = useAuth()
  const { socket, isConnected } = useConnection()
  const [saving, setSaving] = useState(false)
  const signup = session?.signups.find(s => s.user.id === loggedInUser?.id)
  const canManageSignups = isLoggedIn && loggedInUser.role !== 'user'
  const isPollOpen = !!session && isDatePollOpen(session)
  const disabled =
    !session ||
    isPollOpen ||
    !isLoggedIn ||
    isLoading ||
    !isConnected ||
    saving ||
    session.status === 'cancelled' ||
    (isPast(session) && !canManageSignups)

  function handleRsvp(response: SessionResponse, user = loggedInUser) {
    if (disabled || !user) return
    setSaving(true)
    toast.promise(
      updateSignup(socket, session.id, user.id, response).finally(() =>
        setSaving(false)
      ),
      loc.no.session.rsvp.response
    )
  }

  return {
    disabled,
    handleRsvp,
    signup,
    isPollOpen,
    canManageSignups,
  }
}
