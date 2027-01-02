import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import type { QueuedEntry } from '@common/models/activeEntry'
import { pendingMatches } from '@common/utils/tournament'
import { useOpenMatchBroadcast } from './useOpenMatchBroadcast'

export function useSessionActivity(session: string | undefined) {
  const { activeEntryQueues, tournaments } = useData()
  const { loggedInUser } = useAuth()
  const { open } = useTimeEntryInput()
  const openBroadcast = useOpenMatchBroadcast()
  const queue = session ? activeEntryQueues.get(session) : undefined
  const tournament = tournaments?.find(
    t => t.config.session === session && t.status === 'started' && !t.cancelled
  )
  const ownMatch =
    loggedInUser &&
    tournament &&
    pendingMatches(tournament.matches).find(
      m =>
        m.id !== queue?.now?.entry.id &&
        [m.user1, m.user2].includes(loggedInUser.id)
    )
  const onOpen = (queued: QueuedEntry) => () => {
    if (queued.kind === 'timeEntry') open(queued.entry)
    else openBroadcast(queued.entry)
  }
  return { queue, tournament, ownMatch, onOpen }
}
