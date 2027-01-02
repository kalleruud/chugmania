import { useActiveEntries } from '@/hooks/useActiveEntries'
import type { Match } from '@common/models/match'
import { getTrackName, type Track } from '@common/models/track'
import { formatTime } from '@common/utils/time'
import NowBadge from '../now/NowBadge'
import { BestChugIcon } from '../row/BestChugIcon'
import MatchStartTime from './MatchStartTime'
import type { matchResult } from './matchResult'

export default function MatchDetails({
  match,
  track,
  result,
}: Readonly<{
  match: Match
  track?: Track
  result: ReturnType<typeof matchResult>
}>) {
  const now = useActiveEntries().getNow('match', match.id)
  const name = track && getTrackName(track)
  return (
    <span className='flex w-full min-w-0 items-center gap-2 text-sm font-medium text-muted-foreground empty:hidden'>
      {name && (
        <span
          title={name}
          className='min-w-0 truncate font-kh-interface uppercase'>
          <span className='mr-1 text-primary'>#</span>
          {name}
        </span>
      )}
      <span className='ml-auto flex shrink-0 items-center gap-1 empty:hidden'>
        {now && <NowBadge now={now} />}
        {!now && match.status === 'planned' && <MatchStartTime match={match} />}
        <BestChugIcon kind={result.chugBest} />
        {result.duration !== null && (
          <span className='metric text-foreground'>
            {result.lapBest && (
              <span className='sr-only'>
                {result.lapBest === 'global'
                  ? 'Banerekord'
                  : 'Personlig beste'}{' '}
              </span>
            )}
            {formatTime(result.duration)}
          </span>
        )}
      </span>
    </span>
  )
}
