import { Card } from '@/components/ui/card'
import { useData } from '@/contexts/DataContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
import { twMerge } from 'tailwind-merge'
import LeaderboardColumns from '../LeaderboardColumns'
import { TrackRow } from '../track/TrackRow'
import { Empty } from '../ui/empty'
import { groupMatchesByTrack } from './groupMatchesByTrack'
import MatchCard from './MatchCard'
import MatchRow from './MatchRow'

export default function MatchList({
  matches,
  hideTracks = false,
  draft = false,
  compact = false,
  mobileLimit = matches.length,
}: Readonly<{
  matches: Match[]
  hideTracks?: boolean
  draft?: boolean
  compact?: boolean
  mobileLimit?: number
}>) {
  const { tracks } = useData()
  const openBroadcast = useOpenMatchBroadcast()
  const { getNow } = useActiveEntries()

  if (matches.length === 0) {
    return (
      <Empty className='border border-input text-sm text-muted-foreground'>
        {loc.no.match.noMatches}
      </Empty>
    )
  }

  const groups = hideTracks
    ? [{ track: null, matches }]
    : groupMatchesByTrack(matches)
  const hidden = new Set(matches.slice(mobileLimit))
  return (
    <LeaderboardColumns>
      {groups.map(group => {
        const separatorTrack = tracks?.find(track => track.id === group.track)
        return (
          <Card
            className={twMerge(
              'gap-0 py-0',
              hidden.has(group.matches[0]) && 'max-md:hidden'
            )}
            key={group.matches[0].id}>
            {separatorTrack && (
              <TrackRow
                item={separatorTrack}
                className='@container/track border-b px-2 py-3 [&_.metric]:wrap-anywhere [&_.metric]:whitespace-normal'
              />
            )}
            <div className='flex flex-col divide-y'>
              {group.matches.map(match => {
                const props = {
                  item: match,
                  className: twMerge(
                    'rounded-none px-4 py-3',
                    compact &&
                      'min-h-12 gap-2 border-b px-3 py-1 last:border-b-0',
                    hidden.has(match) && 'max-md:hidden'
                  ),
                  onClick: draft ? undefined : () => openBroadcast(match),
                }
                if (!compact && getNow('match', match.id))
                  return <MatchCard key={match.id} {...props} hideTrack />
                return (
                  <MatchRow
                    key={match.id}
                    {...props}
                    compact={compact}
                    hideSchedule={hideTracks}
                  />
                )
              })}
            </div>
          </Card>
        )
      })}
    </LeaderboardColumns>
  )
}
