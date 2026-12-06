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
import RaceLine, { type RaceLane } from './RaceLine'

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

  const raceLanes: RaceLane[] = seats.map((seat, i) => ({
    name: shortName(seat),
    color: colors[i],
    lane: lanes[i],
    car:
      states[i].finished || (!live && !states[i].dnf)
        ? null
        : carPosition(layout, seat.driver, records, states[i].clock),
    finished: states[i].finished && hasFinished(seat.driver),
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
      <div
        className={twMerge(
          'grid flex-1 items-center gap-[3vh]',
          isMatch
            ? 'md:grid-cols-[1fr_minmax(0,22vw)_1fr]'
            : 'md:grid-cols-[3fr_2fr]'
        )}>
        <DriverBlock
          seat={seats[0]}
          color={colors[0]}
          state={states[0]}
          badge={badgeFor(0)}
          dim={dimFor(0)}
          loser={winner === 1}
          status={status}
          big={!isMatch}
        />
        {isMatch ? (
          <>
            <div className='order-last flex flex-col items-center gap-[2vh] md:order-none'>
              {track && <TrackMinimap track={track} className='max-h-[30vh]' />}
              {gapMs !== null && <Gap ms={gapMs} />}
            </div>
            <DriverBlock
              seat={seats[1]}
              color={colors[1]}
              state={states[1]}
              badge={badgeFor(1)}
              dim={dimFor(1)}
              loser={winner === 0}
              status={status}
              align='right'
            />
          </>
        ) : (
          track && <TrackMinimap track={track} className='max-h-[45vh]' />
        )}
      </div>
      {showLine && <RaceLine layout={layout} lanes={raceLanes} />}
    </div>
  )
}

function shortName({ user, fallback }: RaceSeat): string {
  if (!user) return fallback
  return user.shortName ?? user.lastName ?? user.firstName
}

function Gap({ ms }: Readonly<{ ms: number }>) {
  return (
    <div
      className='flex items-center gap-3 text-[min(7vh,3.5rem)] leading-none'
      aria-label={loc.no.entry.gap}>
      <ArrowLeftRight className='size-[0.5em] text-muted-foreground' />
      <span className='font-f1-italic tabular-nums'>
        +{formatTime(ms, true)}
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
}>) {
  const { user, fallback } = seat
  const first = user?.lastName ? user.firstName : ''
  const last = user ? (user.lastName ?? user.firstName) : fallback
  const label = seatLabel(state, status)
  const right = align === 'right'
  const running =
    status === 'in_progress' &&
    !state.finished &&
    !state.dnf &&
    state.clock !== null
  return (
    <div
      className={twMerge(
        'flex min-w-0 flex-col gap-[1vh] transition-opacity',
        right && 'md:items-end md:text-right',
        (state.dnf || loser) && 'opacity-45'
      )}>
      <div className='flex h-[min(5vh,2.5rem)] items-center'>
        {badge && <Badge kind={badge} />}
      </div>
      {first && (
        <span className='font-f1 text-[min(5vh,3rem)] leading-none text-foreground/70'>
          {first}
        </span>
      )}
      <FitText
        length={Math.max(last.length, 4)}
        max={big ? '20vh' : '16vh'}
        ratio={100}
        className='font-f1-black uppercase'>
        <span style={{ color: user ? color : undefined }}>{last}</span>
      </FitText>
      {label && (
        <FitText
          length={Math.max(label.length, 7)}
          max={big ? '22vh' : '14vh'}
          ratio={135}
          className={twMerge(
            'tabular-nums',
            state.dnf
              ? 'font-f1-black text-muted-foreground'
              : 'font-f1-italic',
            dim && !state.dnf && 'opacity-50'
          )}>
          {running && (
            <span className='mr-[0.25em] inline-block size-[0.2em] -translate-y-[0.15em] rounded-full bg-primary align-middle motion-safe:animate-pulse' />
          )}
          {label}
        </FitText>
      )}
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
