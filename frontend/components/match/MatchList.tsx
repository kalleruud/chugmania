import { useAuth } from '@/contexts/AuthContext'
import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenBroadcast } from '@/hooks/useOpenBroadcast'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { PlusIcon } from '@heroicons/react/24/solid'
import { Fragment } from 'react'
import { TrackRow } from '../track/TrackRow'
import { Button } from '../ui/button'
import { Empty } from '../ui/empty'
import MatchCard from './MatchCard'
import MatchRow from './MatchRow'

export type MatchListProps = {
  track?: string
  user?: string
  session?: string
  matches: Match[]
  managed?: boolean
  hideTrack?: boolean
  trackSeparators?: boolean
}

type TrackGroup = { track: Match['track']; matches: Match[] }

function groupByTrack(matches: Match[], byTrack?: boolean): TrackGroup[] {
  if (!byTrack) return [{ track: null, matches }]
  const groups: TrackGroup[] = []
  for (const match of matches) {
    const last = groups.at(-1)
    if (last?.track === match.track) last.matches.push(match)
    else groups.push({ track: match.track, matches: [match] })
  }
  return groups
}

export default function MatchList({
  matches,
  track,
  user,
  session,
  hideTrack,
  trackSeparators,
  managed,
}: Readonly<MatchListProps>) {
  const { isLoggedIn } = useAuth()
  const { tracks } = useData()
  const { openMatch } = useTimeEntryInput()
  const openBroadcast = useOpenBroadcast()
  const { getNow } = useActiveEntries()

  if (matches.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {isLoggedIn && !managed && (
          <Button
            variant='outline'
            size='sm'
            className='w-fit text-muted-foreground'
            onClick={() => openMatch({ track, user1: user, session })}>
            <PlusIcon />
            {loc.no.match.new}
          </Button>
        )}
        {!isLoggedIn && loc.no.match.noMatches}
      </Empty>
    )
  }

  return (
    <div className='flex flex-col gap-2'>
      {groupByTrack(matches, trackSeparators).map(group => {
        const separatorTrack =
          group.track === null
            ? null
            : tracks?.find(track => track.id === group.track)
        return (
          <Fragment key={group.matches[0].id}>
            {trackSeparators && separatorTrack !== undefined && (
              <TrackRow item={separatorTrack} className='border-b px-2 py-3' />
            )}
            <div className='flex flex-col rounded-sm bg-background-secondary'>
              {group.matches.map(match => {
                const isNow = !!getNow('match', match.id)
                const props = {
                  item: match,
                  onClick: () => openBroadcast(match),
                  hideTrack: hideTrack || trackSeparators || (isNow && !!track),
                }
                if (isNow)
                  return (
                    <MatchCard
                      key={match.id}
                      className='rounded-none px-4 py-3'
                      {...props}
                    />
                  )
                return (
                  <MatchRow
                    key={match.id}
                    className='px-4 py-3'
                    stageHeading={managed}
                    {...props}
                  />
                )
              })}
            </div>
          </Fragment>
        )
      })}

      {isLoggedIn && !managed && (
        <Button
          variant='ghost'
          size='sm'
          className='w-fit text-muted-foreground'
          onClick={() => openMatch({ track, user1: user, session })}>
          <PlusIcon />
          {loc.no.match.new}
        </Button>
      )}
    </div>
  )
}
