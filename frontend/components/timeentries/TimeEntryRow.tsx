import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import type {
  GapType,
  LeaderboardEntryGap,
  TimeEntry,
} from '@common/models/timeEntry'
import { getTrackName } from '@common/models/track'
import { getChugBest, getLapBest } from '@common/utils/bests'
import { formatTime } from '@common/utils/time'
import * as HeroIcons from '@heroicons/react/24/solid'
import { MinusIcon } from '@heroicons/react/24/solid'
import { ClipboardClock, FilePenLine, Timer } from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
} from 'react'
import { twMerge } from 'tailwind-merge'
import NowButton from '../now/NowButton'
import { BestChugIcon } from '../row/BestChugIcon'
import { bestRowClassName } from '../row/bestRow'
import type { BaseRowProps } from '../row/RowProps'

type TimeEntryRowProps = BaseRowProps<TimeEntry> & {
  required?: boolean
  position?: number | null
  gap?: LeaderboardEntryGap
  gapType?: GapType
  onChangeGapType: () => void
  showTrack?: boolean
}

const breakpoints = {
  none: 0,
  sm: 180,
  md: 270,
  lg: 360,
  xl: 640,
}

export function PositionBadgePart({
  position,
  status,
}: Readonly<{
  position: TimeEntryRowProps['position']
  status: EntryStatus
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
      {!position && !isPending && (
        <MinusIcon className='text-muted-foreground' />
      )}
    </div>
  )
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
  onChangeGapType: () => void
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
  onChangeGapType,
  showTrack,
  ...rest
}: Readonly<TimeEntryRowProps>) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [width, setWidth] = useState(breakpoints.md)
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
  const name =
    userInfo?.shortName ??
    userInfo?.lastName ??
    userInfo?.firstName ??
    loc.no.match.unknownUser

  const isDNF = lapTime.status === 'completed' && lapTime.duration === null

  useEffect(() => {
    if (!containerRef.current) return
    const el = containerRef.current
    const ro = new ResizeObserver(entries => {
      const w = entries[0]?.contentRect.width
      if (typeof w === 'number') setWidth(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const show = useMemo(() => {
    return {
      time: width >= breakpoints.none,
      pos: width >= breakpoints.sm,
      gap: width >= breakpoints.lg,
      date: width >= breakpoints.xl,
    }
  }, [width])

  return (
    <div
      ref={containerRef}
      className={twMerge(
        'flex cursor-pointer items-center gap-4 rounded-md hover:bg-foreground/5',
        (isDNF || lapTime.status === 'cancelled') && 'opacity-50',
        className,
        bestRowClassName(lapBest)
      )}
      title={lapTime.comment ?? undefined}
      {...rest}>
      {show.pos && (
        <PositionBadgePart position={gap?.position} status={lapTime.status} />
      )}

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

      {show.gap && gap && (
        <GapPart
          gap={gap}
          gapType={gapType}
          onChangeGapType={onChangeGapType}
        />
      )}
      {show.time && (
        <TimePart duration={lapTime.duration} status={lapTime.status} />
      )}
      <NowButton kind='timeEntry' entry={lapTime} subject={name} />
    </div>
  )
}
