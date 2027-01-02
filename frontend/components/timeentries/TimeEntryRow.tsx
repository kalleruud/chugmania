import { useData } from '@/contexts/DataContext'
import { shortName } from '@/lib/lookup-utils'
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
import { MinusIcon } from '@heroicons/react/24/solid'
import { ClipboardClock, FilePenLine, Timer } from 'lucide-react'
import { type ComponentType, type ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'

import EntryRow, { type EntryRowProps } from '../row/EntryRow'

type TimeEntryRowProps = EntryRowProps<TimeEntry> & {
  required?: boolean
  position?: number | null
  gap?: LeaderboardEntryGap
  gapType?: GapType
  showTrack?: boolean
  drivingTime?: boolean
}

const statusIcons: Partial<Record<EntryStatus, typeof Timer>> = {
  draft: FilePenLine,
  in_progress: Timer,
  planned: ClipboardClock,
}
export function PositionBadgePart({
  position,
  status,
  EmptyIcon,
  upcoming,
}: Readonly<{
  position: TimeEntryRowProps['position']
  status: EntryStatus
  upcoming?: boolean
  EmptyIcon?: ComponentType<{ className?: string }>
}>) {
  const Icon = statusIcons[status] ?? (!position && (EmptyIcon ?? MinusIcon))
  return (
    <div
      className={twMerge(
        'flex w-6 flex-none items-center justify-center rounded-sm font-kh-interface uppercase',
        upcoming ? '@max-[292px]/row:hidden' : '@max-[180px]/row:hidden'
      )}
      aria-label={
        !Icon && position ? `#${position}` : loc.no.common.status[status]
      }>
      {Icon ? (
        <Icon
          className={twMerge(
            'text-muted-foreground',
            Icon !== MinusIcon && 'size-5'
          )}
          aria-label={loc.no.common.status[status]}
        />
      ) : (
        <span className='text-muted-foreground'>{position}</span>
      )}
    </div>
  )
}

export function NameCellPart({
  name,
  className,
}: Readonly<{ name: string; className?: string }>) {
  return (
    <div className={twMerge('font-f1-bold truncate uppercase', className)}>
      {name}
    </div>
  )
}

export function Marker({
  show,
  symbol,
  className,
}: Readonly<{
  show: boolean | undefined | null
  symbol: ReactNode
  className?: string
}>) {
  if (!show) return null
  return (
    <span
      className={twMerge(
        'font-f1-bold truncate text-primary uppercase',
        className
      )}>
      {symbol}
    </span>
  )
}

export function TimePart({
  duration,
  status,
}: Readonly<{ duration?: number | null; status: TimeEntry['status'] }>) {
  if (duration != null)
    return (
      <div className='metric'>{formatTime(duration).replace(/^0/, '')}</div>
    )
  if (status === 'completed')
    return (
      <div className='metric text-muted-foreground'>{loc.no.timeEntry.dnf}</div>
    )
  return <MinusIcon className='size-4 text-muted-foreground' />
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
        'flex items-center justify-end truncate font-kh-interface text-sm text-muted-foreground uppercase tabular-nums @max-[292px]/row:hidden'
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
  const { users, tracks, bests } = useData()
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
  const track = showTrack
    ? tracks?.find(t => t.id === lapTime.track)
    : undefined
  const name = shortName(userInfo)

  const isDNF = lapTime.status === 'completed' && lapTime.duration === null

  return (
    <EntryRow
      label={name}
      className={twMerge(
        '@container/row flex cursor-pointer items-center gap-4 rounded-md hover:bg-foreground/5',
        (isDNF || lapTime.status === 'cancelled') && 'opacity-50',
        className,
        !drivingTime && bestRowClassName(lapBest)
      )}
      title={lapTime.comment ?? undefined}
      {...rest}>
      <PositionBadgePart position={gap?.position} status={lapTime.status} />

      <NameCellPart
        name={name}
        className={twMerge(isDNF && 'text-muted-foreground')}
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

      <span className='mr-auto' />

      <Marker show={required} symbol='!' />
      <BestChugIcon kind={chugBest} />

      {gap && <GapPart gap={gap} gapType={gapType} />}
      <TimePart
        duration={drivingTime ? getDrivingDuration(lapTime) : lapTime.duration}
        status={lapTime.status}
      />
      <NowButton kind='timeEntry' entry={lapTime} subject={name} />
    </EntryRow>
  )
}
