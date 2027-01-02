import { useActiveEntries } from '@/hooks/useActiveEntries'
import type { Match } from '@common/models/match'
import { formatTime } from '@common/utils/time'
import { twMerge } from 'tailwind-merge'
import NowBadge from '../now/NowBadge'
import { BestChugIcon } from '../row/BestChugIcon'
import MatchStartTime from './MatchStartTime'
import type { matchResult } from './matchResult'

export default function MatchDetails({
  match,
  result,
  className,
}: Readonly<{
  match: Match
  className?: string
  result: ReturnType<typeof matchResult>
}>) {
  const now = useActiveEntries().getNow('match', match.id)
  return (
    <span
      className={twMerge(
        'flex shrink-0 items-center gap-1 text-sm font-medium text-muted-foreground empty:hidden',
        className
      )}>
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
  )
}
