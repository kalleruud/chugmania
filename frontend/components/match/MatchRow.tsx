import { useData } from '@/contexts/DataContext'
import { useMatch } from '@/hooks/useMatch'
import { useRowBreakpoints } from '@/hooks/useRowBreakpoints'
import loc from '@common/locale/locales'
import type { GapType, LeaderboardEntryGap } from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { getChugBest, getLapBest, getWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset, stageName } from '@common/utils/tournament'
import { MinusIcon } from '@heroicons/react/24/solid'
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
import type { MatchProps } from './MatchProps'

type MatchRowProps = MatchProps & {
  gap?: LeaderboardEntryGap
  gapType?: GapType
}

export default function MatchRow({
  className,
  item: match,
  hideTrack,
  gap,
  gapType,
  children,
  ...rest
}: Readonly<MatchRowProps>) {
  const { containerRef, show } = useRowBreakpoints()
  const { users, tracks, bests } = useData()
  const { canSetResult, toggleWinner } = useMatch(match)
  const track = hideTrack ? undefined : tracks?.find(t => t.id === match.track)

  const isCancelled = match.status === 'cancelled' && !match.tournament?.awarded
  const isPlanned = match.status === 'planned'
  const canToggleWinner = canSetResult && isPlanned
  const user2First = !!match.winner && match.winner === match.user2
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
  const [first, second] = user2First ? seats.toReversed() : seats
  const name = (seat: (typeof seats)[number]) =>
    shortName(
      users?.find(u => u.id === seat.id),
      seat.slot
    )

  const winnerDuration = getWinnerDuration(match, match.winner)
  const lapBest =
    bests &&
    getLapBest(bests, match.winner, match.track, winnerDuration, match.status)
  const chugBest = (seat: (typeof seats)[number]) =>
    bests && getChugBest(bests, seat.id, seat.chug, match.status)

  return (
    <div
      ref={containerRef}
      className={twMerge(
        'flex cursor-pointer items-center gap-4 rounded-md hover:bg-foreground/5',
        isCancelled && 'opacity-50',
        className,
        bestRowClassName(lapBest)
      )}
      title={match.comment ?? undefined}
      {...rest}>
      {show.pos && (
        <PositionBadgePart position={gap?.position} status={match.status} />
      )}

      <div className='flex min-w-0 items-center gap-1.5'>
        <SeatName
          name={name(first)}
          userId={first.id}
          className='flex-none'
          onToggle={canToggleWinner ? toggleWinner : undefined}
        />
        <span className='flex-none font-kh-interface text-sm text-muted-foreground lowercase'>
          {loc.no.match.vs}
        </span>
        <SeatName
          name={name(second)}
          userId={second.id}
          className='text-muted-foreground'
          onToggle={canToggleWinner ? toggleWinner : undefined}
        />
      </div>
      <Marker className='-mx-2' show={!!match.comment} symbol='*' />
      {track && (
        <span className='truncate font-kh-interface tabular-nums'>
          <span className='mr-1 text-primary'>#</span>
          {getTrackName(track)}
        </span>
      )}
      {match.stage && (
        <Badge
          variant='outline'
          className='-mx-2 flex-none text-muted-foreground'>
          {match.tournament?.label ?? stageName(match.stage)}
        </Badge>
      )}
      {match.tournament?.awarded && <Badge>{loc.no.tournament.awarded}</Badge>}
      {isInactiveFinalReset(match) && isPlanned && (
        <Badge>{loc.no.tournament.conditional}</Badge>
      )}

      <div className='ml-auto flex flex-none items-center gap-4'>
        {children}

        <BestChugIcon kind={chugBest(first)} />
        <BestChugIcon kind={chugBest(second)} />

        {show.gap && gap && <GapPart gap={gap} gapType={gapType} />}
        {winnerDuration === null ? (
          <MinusIcon className='size-4 flex-none text-muted-foreground' />
        ) : (
          <TimePart duration={winnerDuration} status={match.status} />
        )}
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
  className,
  onToggle,
}: Readonly<{
  name: string
  userId: string | null
  className?: string
  onToggle?: (userId: string) => void
}>) {
  if (!onToggle || !userId)
    return (
      <NameCellPart name={name} className={twMerge('min-w-0', className)} />
    )
  return (
    <button
      type='button'
      className={twMerge(
        'min-w-0 border-b-2 border-transparent transition-colors hover:border-primary',
        className
      )}
      onClick={e => {
        e.stopPropagation()
        onToggle(userId)
      }}>
      <NameCellPart name={name} />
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
