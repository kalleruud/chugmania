import { useData } from '@/contexts/DataContext'
import { useRowBreakpoints } from '@/hooks/useRowBreakpoints'
import { sectorLengths } from '@/lib/minimap'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import {
  getDrivingDuration,
  type GapType,
  type LeaderboardEntryGap,
  type TimeEntry,
} from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import { getChugBest, getLapBest } from '@common/utils/bests'
import { formatTime } from '@common/utils/time'
import * as HeroIcons from '@heroicons/react/24/solid'
import { MinusIcon } from '@heroicons/react/24/solid'
import { ClipboardClock, FilePenLine, Timer } from 'lucide-react'
import { type ComponentProps, type ComponentType } from 'react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'
import type { BaseRowProps } from '../row/RowProps'
import SectorBar from './SectorBar'

type TimeEntryRowProps = BaseRowProps<TimeEntry> & {
  required?: boolean
  position?: number | null
  gap?: LeaderboardEntryGap
  gapType?: GapType
  showTrack?: boolean
  drivingTime?: boolean
}

export function PositionBadgePart({
  position,
  status,
  EmptyIcon,
}: Readonly<{
  position: TimeEntryRowProps['position']
  status: EntryStatus
  EmptyIcon?: ComponentType<{ className?: string }>
}>) {
  const isPending =
    status === 'draft' || status === 'in_progress' || status === 'planned'
  return (
    <div
      className={twMerge(
        'flex w-6 flex-none items-center justify-center rounded-sm font-kh-interface uppercase'
      )}
      aria-label={position ? `#${position}` : loc.no.common.status[status]}>
      {position && !isPending && (
        <span className='text-primary'>{position}</span>
      )}
      {status === 'draft' && (
        <FilePenLine
          aria-label='Utkast'
          className='size-5 text-muted-foreground'
        />
      )}
      {status === 'in_progress' && (
        <Timer
          aria-label={loc.no.common.status.in_progress}
          className='size-5 text-muted-foreground'
        />
      )}
      {status === 'planned' && (
        <ClipboardClock
          aria-label='Planlagt'
          className='size-5 text-muted-foreground'
        />
      )}
      {!position && !isPending && <EmptyPositionIcon Icon={EmptyIcon} />}
    </div>
  )
}

function EmptyPositionIcon({
  Icon,
}: Readonly<{ Icon?: ComponentType<{ className?: string }> }>) {
  if (!Icon) return <MinusIcon className='text-muted-foreground' />
  return <Icon className='size-5 text-muted-foreground' />
}

export function NameCellPart({
  name,
  className,
  ...props
}: Readonly<
  {
    name: string
  } & ComponentProps<'div'>
>) {
  return (
    <div
      className={twMerge('font-f1-bold truncate uppercase', className)}
      {...props}>
      {name}
    </div>
  )
}

export function Marker({
  show,
  symbol,
  Icon,
  className,
  ...props
}: Readonly<
  {
    show: boolean | undefined | null
  } & (
    | {
        symbol: string
        Icon?: undefined
      }
    | {
        symbol?: undefined
        Icon: (typeof HeroIcons)[keyof typeof HeroIcons]
      }
  ) &
    ComponentProps<'span'>
>) {
  if (!show) return null
  return (
    <span
      className={twMerge(
        'font-f1-bold truncate text-primary uppercase',
        className
      )}
      {...props}>
      {Icon !== undefined && <Icon className='size-4' />}
      {symbol !== undefined && symbol}
    </span>
  )
}

export function TimePart({
  duration,
  status,
}: Readonly<{ duration?: number | null; status: TimeEntry['status'] }>) {
  const isMissing = duration === null || duration === undefined
  if (isMissing && status !== 'completed')
    return <MinusIcon className='size-4 text-muted-foreground' />
  const isDNF = isMissing
  const label = isMissing
    ? loc.no.timeEntry.dnf
    : formatTime(duration).replace(/^0/, '')
  return (
    <div
      className={twMerge(
        'font-f1-italic items-center uppercase tabular-nums',
        isDNF ? 'text-muted-foreground' : ''
      )}>
      {label}
    </div>
  )
}

export function GapPart({
  gap,
  gapType = 'leader',
}: Readonly<{
  gap: LeaderboardEntryGap
  gapType?: GapType
}>) {
  const duration = gapType === 'leader' ? gap.leader : gap.previous

  const label =
    gap.position === 1
      ? gapType.toUpperCase()
      : '+' + formatTime(duration ?? 0, true)

  return (
    <div
      className={
        'font-f1-italic flex items-center justify-end truncate text-sm text-muted-foreground uppercase tabular-nums'
      }>
      {label}
    </div>
  )
}

export default function TimeEntryRow({
  className,
  item: lapTime,
  required,
  gap,
  gapType,
  showTrack,
  drivingTime,
  ...rest
}: Readonly<TimeEntryRowProps>) {
  const { containerRef, show } = useRowBreakpoints()
  const { users, tracks, bests, sectorTimes } = useData()
  const sectors = sectorTimes.get(lapTime.id)
  const lapBest =
    bests &&
    getLapBest(
      bests,
      lapTime.user,
      lapTime.track,
      lapTime.duration,
      lapTime.status
    )
  const chugBest =
    bests &&
    getChugBest(bests, lapTime.user, lapTime.chugDurationMs, lapTime.status)
  const userInfo = users ? users.find(u => u.id === lapTime.user) : null
  const entryTrack = tracks?.find(t => t.id === lapTime.track)
  const track = showTrack ? entryTrack : undefined
  const route = entryTrack?.metadata?.route
  const lengths = route ? sectorLengths(route) : []
  const name =
    userInfo?.shortName ??
    userInfo?.lastName ??
    userInfo?.firstName ??
    loc.no.match.unknownUser

  const isDNF = lapTime.status === 'completed' && lapTime.duration === null

  return (
    <div
      ref={containerRef}
      className={twMerge(
        'flex cursor-pointer items-center gap-4 rounded-md hover:bg-foreground/5',
        (isDNF || lapTime.status === 'cancelled') && 'opacity-50',
        className,
        !drivingTime && bestRowClassName(lapBest)
      )}
      title={lapTime.comment ?? undefined}
      {...rest}>
      {show.pos && (
        <PositionBadgePart position={gap?.position} status={lapTime.status} />
      )}

      <NameCellPart
        name={name}
        className={twMerge(
          isDNF && 'text-muted-foreground',
          sectors && 'sm:min-w-14'
        )}
      />
      <Marker
        className='-mx-2 text-yellow-500'
        show={lapTime.tieBreaker}
        symbol='*'
      />
      <Marker className='-mx-2' show={!!lapTime.comment} symbol='*' />
      {track && (
        <span className='truncate font-kh-interface tabular-nums'>
          <span className='mr-1 text-primary'>#</span>
          {getTrackName(track)}
        </span>
      )}

      {sectors && (
        <div className='hidden min-w-0 flex-1 px-4 sm:flex lg:px-8'>
          <SectorBar
            sectors={sectors}
            lengths={lengths}
            showLap={(entryTrack?.totalLaps ?? 1) > 1}
            className='w-52 max-w-full'
          />
        </div>
      )}
      <span className={twMerge('mr-auto', sectors && 'sm:hidden')} />

      <Marker show={required} symbol='!' />
      <BestChugIcon kind={chugBest} />

      {show.gap && gap && <GapPart gap={gap} gapType={gapType} />}
      {show.time && (
        <TimePart
          duration={
            drivingTime ? getDrivingDuration(lapTime) : lapTime.duration
          }
          status={lapTime.status}
        />
      )}
      <NowButton kind='timeEntry' entry={lapTime} subject={name} />
    </div>
  )
}
