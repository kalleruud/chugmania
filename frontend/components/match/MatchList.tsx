import { useData } from '@/contexts/DataContext'
import { useActiveEntries } from '@/hooks/useActiveEntries'
import { useOpenMatchBroadcast } from '@/hooks/useOpenMatchBroadcast'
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

export default function MatchList({
  matches,
  hideTracks = false,
}: Readonly<{ matches: Match[]; hideTracks?: boolean }>) {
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
    <div className='flex flex-col gap-2'>
      {groups.map(group => {
        const separatorTrack = tracks?.find(track => track.id === group.track)
        return (
          <Fragment key={group.matches[0].id}>
            {separatorTrack && (
              <TrackRow item={separatorTrack} className='border-b px-2 py-3' />
            )}
            <div className='flex flex-col rounded-sm bg-background-secondary'>
              {group.matches.map(match => {
                const isNow = !!getNow('match', match.id)
                const MatchComponent = isNow ? MatchCard : MatchRow
                return (
                  <MatchComponent
                    key={match.id}
                    item={match}
                    className={isNow ? 'rounded-none px-4 py-3' : 'px-4 py-3'}
                    onClick={() => openBroadcast(match)}
                    hideTrack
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
