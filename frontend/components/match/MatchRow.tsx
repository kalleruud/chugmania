import { useData } from '@/contexts/DataContext'
import { useMatch } from '@/hooks/useMatch'
import { useRowBreakpoints } from '@/hooks/useRowBreakpoints'
import loc from '@common/locale/locales'
import {
  getDrivingDuration,
  type GapType,
  type LeaderboardEntryGap,
} from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getChugBest, getLapBest, getWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { MinusIcon } from '@heroicons/react/24/solid'
import { Swords } from 'lucide-react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'
import {
  GapPart,
  Marker,
  NameCellPart,
  PositionBadgePart,
  TimePart,
} from '../timeentries/TimeEntryRow'
import { Badge } from '../ui/badge'
import BroadcastLink from './BroadcastLink'
import type { MatchProps } from './MatchProps'
import MatchStartTime from './MatchStartTime'

type MatchRowProps = MatchProps & {
  gap?: LeaderboardEntryGap
  gapType?: GapType
  drivingTime?: boolean
}

export default function MatchRow({
  className,
  item: match,
  hideTrack,
  gap,
  gapType,
  drivingTime,
  children,
  ...rest
}: Readonly<MatchRowProps>) {
  const { containerRef, show } = useRowBreakpoints()
  const { users, tracks, bests } = useData()
  const { canSetResult, toggleWinner } = useMatch(match)
  const track = hideTrack ? undefined : tracks?.find(t => t.id === match.track)

  const isCancelled = match.status === 'cancelled' && !match.tournament?.awarded
  const isPlanned = match.status === 'planned'
  const isUpcoming = isPlanned && !!match.tournament
  const canToggleWinner = canSetResult && isPlanned
  const seats = [
    {
      id: match.user1,
      slot: match.tournament?.slot1,
      chug: match.user1ChugDurationMs,
    },
    {
      id: match.user2,
      slot: match.tournament?.slot2,
      chug: match.user2ChugDurationMs,
    },
  ]
  const winnerSeat = seats.find(seat => !!seat.id && seat.id === match.winner)
  const name = (seat: (typeof seats)[number]) =>
    shortName(
      users?.find(u => u.id === seat.id),
      seat.slot
    )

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

  return (
    <div
      ref={containerRef}
      className={twMerge(
        'flex cursor-pointer items-center gap-4 rounded-md hover:bg-foreground/5',
        isCancelled && 'opacity-50',
        className,
        !drivingTime && bestRowClassName(lapBest)
      )}
      title={match.comment ?? undefined}
      {...rest}>
      {show.pos && (show.gap || !isUpcoming) && (
        <PositionBadgePart
          position={gap?.position}
          status={match.status}
          EmptyIcon={Swords}
        />
      )}

      <div className='flex min-w-0 items-center gap-1.5'>
        <SeatName
          name={name(seats[0])}
          userId={seats[0].id}
          winner={match.winner}
          onToggle={canToggleWinner ? toggleWinner : undefined}
        />
        <span className='flex-none font-kh-interface text-sm text-muted-foreground lowercase'>
          {loc.no.match.vs}
        </span>
        <SeatName
          name={name(seats[1])}
          userId={seats[1].id}
          winner={match.winner}
          onToggle={canToggleWinner ? toggleWinner : undefined}
        />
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

        {winnerSeat && <BestChugIcon kind={chugBest(winnerSeat)} />}
        {isUpcoming && <MatchStartTime match={match} />}
        {match.stage && (
          <Badge variant='outline' className='flex-none text-muted-foreground'>
            {match.tournament?.label ?? stageName(match.stage)}
          </Badge>
        )}

        {show.gap && gap && <GapPart gap={gap} gapType={gapType} />}
        {winnerDuration === null && !isUpcoming && (
          <MinusIcon className='size-4 flex-none text-muted-foreground' />
        )}
        {winnerDuration !== null && (
          <TimePart duration={winnerDuration} status={match.status} />
        )}
        {show.gap && <BroadcastLink match={match} />}
        {!isInactiveFinalReset(match) && (
          <NowButton
            kind='match'
            entry={match}
            subject={`${name(seats[0])} ${loc.no.match.vs} ${name(seats[1])}`}
          />
        )}
      </div>
    </div>
  )
}

function SeatName({
  name,
  userId,
  winner,
  onToggle,
}: Readonly<{
  name: string
  userId: string | null
  winner: string | null
  onToggle?: (userId: string) => void
}>) {
  const isWinner = !!userId && userId === winner
  const className = twMerge(
    'max-w-32 min-w-9 border-b-2 border-transparent',
    isWinner && 'border-primary',
    !!winner && !isWinner && 'text-muted-foreground'
  )
  const content = <NameCellPart name={name} />

  if (!onToggle || !userId) return <div className={className}>{content}</div>
  return (
    <button
      type='button'
      className={twMerge(className, 'transition-colors hover:border-primary')}
      onClick={e => {
        e.stopPropagation()
        onToggle(userId)
      }}>
      {content}
    </button>
  )
}

function shortName(user: UserInfo | undefined, slotLabel?: string): string {
  return (
    user?.shortName ??
    user?.lastName ??
    user?.firstName ??
    (slotLabel || loc.no.match.unknownUser)
  )
}
