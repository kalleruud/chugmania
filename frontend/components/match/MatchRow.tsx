import { Button } from '@/components/ui/button'
import { useData } from '@/contexts/DataContext'
import { useMatch } from '@/hooks/useMatch'
import { shortName } from '@/lib/lookup-utils'
import loc from '@common/locale/locales'
import {
  getDrivingDuration,
  type GapType,
  type LeaderboardEntryGap,
} from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import { getChugBest, getLapBest, getWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { MinusIcon } from '@heroicons/react/24/solid'
import { Swords } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'
import EntryRow from '../row/EntryRow'
import {
  GapPart,
  Marker,
  NameCellPart,
  PositionBadgePart,
  TimePart,
} from '../timeentries/TimeEntryRow'
import { Badge } from '../ui/badge'
import type { MatchProps } from './MatchProps'
import MatchStartTime from './MatchStartTime'

type MatchRowProps = MatchProps & {
  gap?: LeaderboardEntryGap
  gapType?: GapType
  compact?: boolean
  drivingTime?: boolean
}

export default function MatchRow({
  className,
  item: match,
  hideTrack,
  gap,
  gapType,
  compact,
  drivingTime,
  children,
  ...rest
}: Readonly<MatchRowProps>) {
  const { users, tracks, bests } = useData()
  const { canSetResult, chooseWinner, actionsDisabled } = useMatch(match)
  const track = hideTrack ? undefined : tracks?.find(t => t.id === match.track)

  const isCancelled = match.status === 'cancelled' && !match.tournament?.awarded
  const isPlanned = match.status === 'planned'
  const isUpcoming = isPlanned && !!match.tournament
  const canChooseWinner = canSetResult && !actionsDisabled && isPlanned
  const seats = [match.user1, match.user2].map((id, index) => ({
    id,
    name: shortName(
      users?.find(u => u.id === id),
      index === 0 ? match.tournament?.slot1 : match.tournament?.slot2
    ),
    chug: index === 0 ? match.user1ChugDurationMs : match.user2ChugDurationMs,
  }))
  const winnerSeat = seats.find(seat => !!seat.id && seat.id === match.winner)
  const totalDuration = getWinnerDuration(match, match.winner)
  const winnerDuration = drivingTime
    ? getDrivingDuration({
        duration: totalDuration,
        chugDurationMs: winnerSeat?.chug ?? null,
      })
    : totalDuration
  const lapBest =
    bests &&
    getLapBest(bests, match.winner, match.track, totalDuration, match.status)
  const chugBest = (seat: (typeof seats)[number]) =>
    bests && getChugBest(bests, seat.id, seat.chug, match.status)

  function renderSeat({ id, name }: (typeof seats)[number]) {
    const { winner } = match
    const isWinner = !!id && id === winner
    const className = twMerge(
      'max-w-32 min-w-9 border-b-2 border-transparent',
      isWinner && 'border-primary',
      !!winner && !isWinner && 'text-muted-foreground'
    )
    const content = <NameCellPart name={name} />

    if (!canChooseWinner || !id)
      return <div className={className}>{content}</div>
    return (
      <Button
        variant='ghost'
        data-action='winner-action'
        type='button'
        className={twMerge(className, 'transition-colors hover:border-primary')}
        onClick={() => chooseWinner(id)}>
        {content}
      </Button>
    )
  }

  const subject = `${seats[0].name} ${loc.no.match.vs} ${seats[1].name}`
  return (
    <EntryRow
      label={subject}
      className={twMerge(
        '@container/row flex items-center gap-4 rounded-md',
        rest.onClick && 'cursor-pointer hover:bg-foreground/5',
        isCancelled && 'opacity-50',
        className,
        !compact && !drivingTime && bestRowClassName(lapBest)
      )}
      title={match.comment ?? undefined}
      {...rest}>
      {!compact && (
        <PositionBadgePart
          position={gap?.position}
          status={match.status}
          EmptyIcon={Swords}
          upcoming={isUpcoming}
        />
      )}

      <div className='flex min-w-0 items-center gap-1.5'>
        {renderSeat(seats[0])}
        <span className='flex-none font-kh-interface text-sm text-muted-foreground lowercase'>
          {loc.no.match.vs}
        </span>
        {renderSeat(seats[1])}
      </div>
      <Marker className='-mx-2' show={!!match.comment} symbol='*' />
      {track && (
        <span
          className={twMerge(
            'truncate font-kh-interface tabular-nums',
            isUpcoming && 'shrink-[9999]'
          )}>
          <span className='mr-1 text-primary'>#</span>
          {getTrackName(track)}
        </span>
      )}
      {match.tournament?.awarded && <Badge>{loc.no.tournament.awarded}</Badge>}
      {isInactiveFinalReset(match) && isPlanned && (
        <Badge>{loc.no.tournament.conditional}</Badge>
      )}

      <div className='ml-auto flex flex-none items-center gap-2 sm:gap-4'>
        {children}

        {!compact && winnerSeat && <BestChugIcon kind={chugBest(winnerSeat)} />}
        {!compact && isUpcoming && <MatchStartTime match={match} />}
        {match.stage && (
          <Badge variant='outline' className='flex-none text-muted-foreground'>
            {match.tournament?.label ?? stageName(match.stage)}
          </Badge>
        )}

        {gap && <GapPart gap={gap} gapType={gapType} />}
        {!compact && winnerDuration === null && !isUpcoming && (
          <MinusIcon className='size-4 flex-none text-muted-foreground' />
        )}
        {!compact && winnerDuration !== null && (
          <TimePart duration={winnerDuration} status={match.status} />
        )}
        {!match.tournament?.readOnly && !isInactiveFinalReset(match) && (
          <NowButton kind='match' entry={match} subject={subject} />
        )}
      </div>
    </EntryRow>
  )
}
