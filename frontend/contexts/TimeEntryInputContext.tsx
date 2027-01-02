import { AppDialogContent } from '@/components/AppDialog'
import TimeEntryInput from '@/components/timeentries/TimeEntryInput'
import { Dialog } from '@/components/ui/dialog'
import { useAuth } from '@/contexts/AuthContext'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import {
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useData } from './DataContext'

type TimeEntryInputContextType = {
  open: (editingTimeEntry?: Partial<TimeEntry>) => void
  openMatch: (editingMatch?: Partial<Match>) => void
}

const TimeEntryInputContext = createContext<
  TimeEntryInputContextType | undefined
>(undefined)

export default function TimeEntryInputProvider({
  children,
}: Readonly<{ children: ReactNode }>) {
  const [pending, setPending] = useState(false)
  const [visible, setVisible] = useState(false)
  const [selection, select] = useState<
    { lap: Partial<TimeEntry> } | { match: Partial<Match> }
  >({ lap: {} })
  const isMatch = 'match' in selection
  const selected = isMatch ? selection.match : selection.lap
  const { loggedInUser, isLoggedIn } = useAuth()

  const { matches, timeEntries, tournaments } = useData()
  const currentTimeEntry: Partial<TimeEntry> | undefined = timeEntries?.find(
    entry => entry.id === selected.id
  )
  const timeEntryTournament = tournaments?.find(
    t => t.config.session === currentTimeEntry?.session
  )
  const timeEntryReadOnly =
    !!selected.id &&
    (!currentTimeEntry ||
      (currentTimeEntry.status === 'cancelled' &&
        loggedInUser?.role === 'user') ||
      (currentTimeEntry.tieBreaker && !!timeEntryTournament?.cancelled))
  const currentMatch: Partial<Match> | undefined = matches?.find(
    m => m.id === selected.id
  )
  const matchReadOnly =
    !!selected.id && (!currentMatch || !!currentMatch.tournament?.readOnly)

  const lap = isMatch ? undefined : (currentTimeEntry ?? selection.lap)
  const match = isMatch ? (currentMatch ?? selection.match) : undefined
  const entry = match ?? lap
  const canEdit =
    isLoggedIn &&
    (isMatch
      ? loggedInUser.role !== 'user' && !matchReadOnly
      : !timeEntryReadOnly &&
        (!currentTimeEntry?.user ||
          loggedInUser.role !== 'user' ||
          currentTimeEntry.user === loggedInUser.id))
  const context = useMemo<TimeEntryInputContextType>(
    () => ({
      open(lap = {}) {
        select({ lap })
        setVisible(true)
      },
      openMatch(match = {}) {
        select({ match })
        setVisible(true)
      },
    }),
    []
  )

  return (
    <TimeEntryInputContext.Provider value={context}>
      <Dialog
        open={visible}
        onOpenChange={next => {
          if (!pending) setVisible(next)
        }}>
        <AppDialogContent
          showCloseButton={!pending}
          aria-describedby={undefined}
          className='gap-0 overflow-hidden p-0 md:p-0 md:has-[[data-duel=true]]:max-w-[760px]'>
          <TimeEntryInput
            key={[isMatch, entry?.id, entry?.updatedAt, match?.winner].join(
              ':'
            )}
            lap={lap}
            match={match}
            pending={pending}
            setPending={setPending}
            disabled={!canEdit}
            close={() => setVisible(false)}
          />
        </AppDialogContent>
      </Dialog>
      {children}
    </TimeEntryInputContext.Provider>
  )
}

export const useTimeEntryInput = () => {
  const context = useContext(TimeEntryInputContext)
  if (!context)
    throw new Error(
      'useTimeEntryInput must be used inside TimeEntryInputProvider'
    )
  return context
}
