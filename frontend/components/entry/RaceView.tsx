import TrackMinimap from '@/components/track/TrackMinimap'
import { useData } from '@/contexts/DataContext'
import { useFrameClock } from '@/hooks/useFrameClock'
import { useTrackRecords } from '@/hooks/useTrackRecords'
import {
  buildLanes,
  carPosition,
  hasFinished,
  leaderGap,
  raceAnchor,
  raceClock,
  raceLayout,
  type ChugRecords,
  type Driver,
} from '@/lib/race'
import loc from '@common/locale/locales'
import type { EntryStatus } from '@common/models/entry'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { formatTime } from '@common/utils/time'
import { ArrowLeftRight, Crown, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { twMerge } from 'tailwind-merge'
import { FitText } from './EntryHero'
import RaceLine, { RaceLaneRow, type RaceLane } from './RaceLine'

export type RaceSeat = {
  user: UserInfo | undefined
  fallback: string
  driver: Driver
}

const SEAT_COLORS = ['#4d8bff', '#3fd6b8']
const SOLO_COLOR = 'var(--foreground)'

function useChugRecords(): ChugRecords {
  const { chugTimes } = useData()
  return useMemo(() => {
    const bests = chugTimes?.best ?? []
    return {
      best: bests.length ? Math.min(...bests.map(c => c.durationMs)) : null,
      personal: new Map(bests.map(c => [c.user, c.durationMs])),
    }
  }, [chugTimes])
}

function finishTime(driver: Driver): number | null {
  return (
    driver.checkpoints.find(c => c.type === 'finish')?.durationMs ??
    driver.durationMs
  )
}

function firstFinish(seats: RaceSeat[]): { seat: number; ms: number } | null {
  let first: { seat: number; ms: number } | null = null
  seats.forEach(({ driver }, seat) => {
    const ms = driver.checkpoints.find(c => c.type === 'finish')?.durationMs
    if (ms !== undefined && (!first || ms < first.ms)) first = { seat, ms }
  })
  return first
}

function cutAt(seat: RaceSeat, ms: number): RaceSeat {
  const checkpoints = seat.driver.checkpoints.filter(c => c.durationMs <= ms)
  const { chugMs } = seat.driver
  return {
    ...seat,
    driver: {
      ...seat.driver,
      checkpoints,
      chugMs: chugMs !== null && chugMs <= ms ? chugMs : null,
    },
  }
}

function seatLabel(state: SeatState, status: EntryStatus): string | null {
  if (state.dnf) return loc.no.timeEntry.dnf
  if (state.clock !== null) return formatTime(state.clock).replace(/^0/, '')
  if (status === 'completed' || status === 'in_progress') return null
  return loc.no.common.status[status]
}

type SeatState = {
  finished: boolean
  dnf: boolean
  clock: number | null
}

function seatStates(
  seats: RaceSeat[],
  status: EntryStatus,
  winner: number | null,
  stopAt: number | null,
  now: number
): SeatState[] {
  const live = status === 'in_progress'
  const anchor = raceAnchor(seats.map(seat => seat.driver))
  return seats.map(({ driver }, i) => {
    const finished =
      live || stopAt !== null ? hasFinished(driver) : driver.durationMs !== null
    const dnf =
      !finished && (stopAt !== null || (status === 'completed' && winner !== i))
    if (finished)
      return {
        finished,
        dnf,
        clock: live
          ? finishTime(driver)
          : (driver.durationMs ?? finishTime(driver)),
      }
    return {
      finished,
      dnf,
      clock:
        live || (dnf && stopAt !== null)
          ? raceClock(driver, anchor, now, stopAt)
          : null,
    }
  })
}

export default function RaceView({
  seats: allSeats,
  track,
  status,
  winner: savedWinner,
  showLine,
}: Readonly<{
  seats: RaceSeat[]
  track: Track | null
  status: EntryStatus
  winner: number | null
  showLine: boolean
}>) {
  const live = status === 'in_progress'
  const isMatch = allSeats.length === 2
  const first = isMatch ? firstFinish(allSeats) : null
  const seats = first ? allSeats.map(seat => cutAt(seat, first.ms)) : allSeats
  const finishers = seats.filter(seat => hasFinished(seat.driver)).length
  const winner = savedWinner ?? (finishers === 1 ? first?.seat : null) ?? null
  const now = useFrameClock(live && !first)
  const records = useTrackRecords(track?.id)
  const chugs = useChugRecords()
  const drivers = seats.map(seat => seat.driver)
  const layout = raceLayout(track, drivers)
  const lanes = buildLanes(layout, drivers, records, chugs)
  const states = seatStates(seats, status, winner, first?.ms ?? null, now)
  const race = leaderGap(drivers)
  const finalGap =
    states.every(state => state.finished) && isMatch
      ? Math.abs((states[0].clock ?? 0) - (states[1].clock ?? 0))
      : null
  const gapMs = finalGap ?? race?.gapMs ?? null
  const colors = isMatch ? SEAT_COLORS : [SOLO_COLOR]
  const nameLength = Math.max(...seats.map(seat => surname(seat).length), 6)
  const labelLength = Math.max(
    ...states.map(state => seatLabel(state, status)?.length ?? 0),
    8
  )

  const raceLanes: RaceLane[] = seats.map((seat, i) => ({
    name: shortName(seat),
    color: colors[i],
    lane: lanes[i],
    car:
      states[i].finished || (!live && !states[i].dnf)
        ? null
        : carPosition(layout, seat.driver, records, states[i].clock),
    dnf: states[i].dnf,
    chugging: live && states[i].clock !== null && lanes[i].chug === null,
  }))

  const dimFor = (i: number) =>
    (winner !== null && winner !== i) ||
    (live && isMatch && race?.leader === 1 - i)

  const badgeFor = (i: number) => {
    if (winner === i) return 'winner'
    if (live && isMatch && race?.leader === i && !states[i].dnf) return 'leader'
    return null
  }

  return (
    <div className='flex flex-1 flex-col justify-between gap-[4vh]'>
      {isMatch && showLine && (
        <RaceLaneRow layout={layout} lane={raceLanes[0]} />
      )}
      {isMatch ? (
        <div className='grid flex-1 content-center gap-[3vh] md:grid-cols-[1fr_minmax(0,24vw)_1fr] md:grid-rows-[1fr_1fr] md:content-stretch md:gap-x-[3vw] md:gap-y-[2vh]'>
          <DriverBlock
            seat={seats[0]}
            color={colors[0]}
            state={states[0]}
            badge={badgeFor(0)}
            dim={dimFor(0)}
            loser={winner === 1}
            status={status}
            nameLength={nameLength}
            labelLength={labelLength}
            className='md:col-start-1 md:row-span-2 md:row-start-1 md:self-start'
          />
          <Gap
            ms={gapMs}
            className='md:col-start-2 md:row-start-2 md:self-start'
          />
          <DriverBlock
            seat={seats[1]}
            color={colors[1]}
            state={states[1]}
            badge={badgeFor(1)}
            dim={dimFor(1)}
            loser={winner === 0}
            status={status}
            align='right'
            nameLength={nameLength}
            labelLength={labelLength}
            className='md:col-start-3 md:row-span-2 md:row-start-1 md:self-end'
          />
          {track && (
            <TrackMinimap
              track={track}
              className='max-h-[30vh] md:col-start-2 md:row-start-1 md:self-end'
            />
          )}
        </div>
      ) : (
        <div className='grid flex-1 content-center gap-[3vh] md:grid-cols-[3fr_2fr] md:items-center'>
          <DriverBlock
            seat={seats[0]}
            color={colors[0]}
            state={states[0]}
            badge={null}
            dim={false}
            loser={false}
            status={status}
            nameLength={nameLength}
            labelLength={labelLength}
            big
          />
          {track && <TrackMinimap track={track} className='max-h-[45vh]' />}
        </div>
      )}
      {isMatch && showLine && (
        <RaceLaneRow layout={layout} lane={raceLanes[1]} />
      )}
      {showLine && (
        <RaceLine layout={layout} lanes={raceLanes} desktop={!isMatch} />
      )}
    </div>
  )
}

function surname({ user, fallback }: RaceSeat): string {
  return user ? (user.lastName ?? user.firstName) : fallback
}

function shortName({ user, fallback }: RaceSeat): string {
  if (!user) return fallback
  return user.shortName ?? user.lastName ?? user.firstName
}

function Gap({
  ms,
  className,
}: Readonly<{ ms: number | null; className?: string }>) {
  return (
    <div
      className={twMerge(
        'flex items-center justify-between gap-3 leading-none md:justify-center',
        ms === null && 'invisible',
        className
      )}
      aria-label={loc.no.entry.gap}>
      <ArrowLeftRight className='size-5 text-muted-foreground md:size-[min(3.5vh,2rem)]' />
      <span className='font-f1-italic text-2xl tabular-nums md:text-[min(6vh,3.5rem)]'>
        +{formatTime(ms ?? 0, true)}
      </span>
    </div>
  )
}

function DriverBlock({
  seat,
  color,
  state,
  badge,
  dim,
  loser,
  status,
  align = 'left',
  big = false,
  nameLength,
  labelLength,
  className,
}: Readonly<{
  seat: RaceSeat
  color: string
  state: SeatState
  badge: 'winner' | 'leader' | null
  dim: boolean
  loser: boolean
  status: EntryStatus
  align?: 'left' | 'right'
  big?: boolean
  nameLength: number
  labelLength: number
  className?: string
}>) {
  const { user } = seat
  const first = user?.lastName ? user.firstName : ''
  const last = surname(seat)
  const label = seatLabel(state, status)
  const right = align === 'right'
  return (
    <div
      className={twMerge(
        'flex min-w-0 flex-col gap-2 transition-opacity md:justify-center md:gap-[1.5vh]',
        right && 'md:items-end md:text-right',
        (state.dnf || loser) && 'opacity-45',
        className
      )}>
      <div
        className={twMerge(
          'flex h-7 items-center md:h-[min(4.5vh,2.5rem)]',
          !badge && 'hidden',
          !badge && !big && 'md:flex'
        )}>
        {badge && <Badge kind={badge} />}
      </div>
      <div className='flex w-full items-end gap-3 md:flex-col md:items-stretch md:gap-[1.5vh]'>
        <div className='flex min-w-0 flex-1 flex-col'>
          <span
            className={twMerge(
              'truncate font-f1 text-base leading-tight text-foreground/70 md:text-[min(4vh,2.5rem)]',
              !first && 'hidden md:block'
            )}>
            {first || '\u00a0'}
          </span>
          <FitText
            length={nameLength}
            max={big ? '16vh' : '13vh'}
            ratio={112}
            className='font-f1-black uppercase'>
            <span style={{ color: user ? color : undefined }}>{last}</span>
          </FitText>
        </div>
        <div
          className={twMerge(
            'w-[48%] shrink-0 text-right md:w-full',
            !label && 'hidden md:block',
            !right && 'md:text-left'
          )}>
          <FitText
            length={labelLength}
            max={big ? '18vh' : '12vh'}
            ratio={125}
            className={twMerge(
              'tabular-nums',
              state.dnf
                ? 'font-f1-black text-muted-foreground'
                : 'font-f1-italic',
              dim && !state.dnf && 'text-foreground/45'
            )}>
            {label ?? '\u00a0'}
          </FitText>
        </div>
      </div>
    </div>
  )
}

function Badge({ kind }: Readonly<{ kind: 'winner' | 'leader' }>) {
  const winner = kind === 'winner'
  const Icon = winner ? Trophy : Crown
  return (
    <span
      title={winner ? loc.no.entry.winner : loc.no.entry.leader}
      aria-label={winner ? loc.no.entry.winner : loc.no.entry.leader}
      className={twMerge(
        'flex h-full items-center rounded-sm px-[0.75em] text-[min(3vh,1.25rem)]',
        winner
          ? 'bg-primary text-primary-foreground'
          : 'border-2 border-foreground'
      )}>
      <Icon className='size-[1.2em]' />
    </span>
  )
}
