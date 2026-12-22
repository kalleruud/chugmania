import { useData } from '@/contexts/DataContext'
import { useTimeEntryInput } from '@/contexts/TimeEntryInputContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { Fragment } from 'react'
import { TrackRow } from '../track/TrackRow'
import { Empty } from '../ui/empty'
import MatchCard from './MatchCard'
import MatchRow from './MatchRow'

type TrackGroup = { track: Match['track']; matches: Match[] }

function groupByTrack(matches: Match[]): TrackGroup[] {
  const groups: TrackGroup[] = []
  for (const match of matches) {
    const last = groups.at(-1)
    if (last?.track === match.track) last.matches.push(match)
    else groups.push({ track: match.track, matches: [match] })
  }
  return groups
}

export default function MatchList({ matches }: Readonly<{ matches: Match[] }>) {
  const { tracks } = useData()
  const { openMatch } = useTimeEntryInput()
  const { getNow } = useActiveEntries()

  if (matches.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {loc.no.match.noMatches}
      </Empty>
    )
  }

  return (
    <div className='flex flex-col gap-2'>
      {groupByTrack(matches).map(group => {
        const separatorTrack =
          group.track === null
            ? null
            : tracks?.find(track => track.id === group.track)
        return (
          <Fragment key={group.matches[0].id}>
            {separatorTrack !== undefined && (
              <TrackRow item={separatorTrack} className='border-b px-2 py-3' />
            )}
            <div className='flex flex-col rounded-sm bg-background-secondary'>
              {group.matches.map(match => {
                const isNow = !!getNow('match', match.id)
                const props = {
                  item: match,
                  onClick: () => {
                    if (!match.tournament?.readOnly) openMatch(match)
                  },
                  hideTrack: true,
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
                    stageHeading
                    {...props}
                  />
                )
              })}
            </div>
          </Fragment>
        )
      })}
    </div>
  )
}
