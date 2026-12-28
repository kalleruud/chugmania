import { useData } from '@/contexts/DataContext'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import type { Track } from '@common/models/track'
import { hasDuration } from '@common/utils/bests'
import { isInactiveFinalReset } from '@common/utils/tournament'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import {
  TimeEntryList,
  type TimeEntryListProps,
} from '../timeentries/TimeEntryList'
import { Spinner } from '../ui/spinner'
import { TrackRow } from './TrackRow'

type TrackLeaderboardProps = {
  track: Track | null
  excludeTournamentMatches?: boolean
} & Omit<TimeEntryListProps, 'track' | 'entries' | 'matches'>

export default function TrackLeaderboard({
  className,
  track,
  user,
  session,
  excludeTournamentMatches,
  ...rest
}: Readonly<TrackLeaderboardProps & ComponentProps<'div'>>) {
  const { timeEntries, matches, isLoadingData } = useData()

  if (isLoadingData)
    return (
      <div className='flex h-32 w-full flex-col items-center-safe justify-center-safe gap-2 rounded-sm border bg-background p-2'>
        <Spinner className='size-6' />
      </div>
    )

  const allEntries: TimeEntry[] = [...timeEntries]
  const entries = [
    ...new Map(allEntries.map(entry => [entry.id, entry])).values(),
  ]
    .filter(te => !session || session === te.session)
    .filter(te => !user || user === te.user)
    .filter(te => (track?.id ?? null) === te.track)

  const allMatches: Match[] = [...matches]
  const filteredMatches = [
    ...new Map(allMatches.map(match => [match.id, match])).values(),
  ]
    .filter(m => !excludeTournamentMatches || !m.tournament)
    .filter(m => !isInactiveFinalReset(m))
    .filter(m => !!session || hasDuration(m))
    .filter(m => !session || session === m.session)
    .filter(m => !user || user === m.user1 || user === m.user2)
    .filter(m => !user || !m.winner || user === m.winner)
    .filter(m => (track?.id ?? null) === m.track)

  if (entries.length === 0 && filteredMatches.length === 0) return undefined

  return (
    <div
      className={twMerge(
        'flex flex-col gap-2 rounded-sm border bg-background p-2',
        className
      )}>
      <TrackRow item={track} />
      <TimeEntryList
        track={track?.id}
        user={user}
        session={session}
        entries={entries}
        matches={filteredMatches}
        {...rest}
      />
    </div>
  )
}
