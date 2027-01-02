import { Card } from '@/components/ui/card'
import { useData } from '@/contexts/DataContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
import loc from '@common/locale/locales'
import type { Match } from '@common/models/match'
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

export default function MatchList({
  matches,
  hideTracks = false,
  draft = false,
}: Readonly<{ matches: Match[]; hideTracks?: boolean; draft?: boolean }>) {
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

  const groups = hideTracks ? [{ track: null, matches }] : groupByTrack(matches)
  return (
    <div className='leaderboards'>
      {groups.map(group => {
        const separatorTrack = tracks?.find(track => track.id === group.track)
        return (
          <Card className='gap-0 py-0' key={group.matches[0].id}>
            {separatorTrack && (
              <TrackRow item={separatorTrack} className='border-b px-2 py-3' />
            )}
            <div className='flex flex-col divide-y'>
              {group.matches.map(match => {
                const isNow = !!getNow('match', match.id)
                const MatchComponent = isNow ? MatchCard : MatchRow
                return (
                  <MatchComponent
                    key={match.id}
                    item={match}
                    className={isNow ? 'rounded-none px-4 py-3' : 'px-4 py-3'}
                    onClick={draft ? undefined : () => openBroadcast(match)}
                    hideTrack
                  />
                )
              })}
            </div>
          </Card>
        )
      })}
    </div>
  )
}
