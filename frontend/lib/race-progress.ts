import { sectorLengths } from '@/lib/minimap'
import type { BroadcastSeat, BroadcastTiming } from '@common/models/broadcast'
import type { Track } from '@common/models/track'
import { formatTime } from '@common/utils/time'

export type Tone = 'best' | 'personal' | 'regular' | 'open'

export type Timed = { duration: number | null; tone: Tone }

export type SectorProgress = Timed & {
  length: number
  fill: number
  isSlower: boolean
}

export type LapProgress = Timed & { sectors: SectorProgress[] }

export type SeatProgress = { chug: Timed; laps: LapProgress[] }

export type Contestant = {
  name: string
  shortName: string
  progress: SeatProgress
}

const FALLBACK_SECTOR_MS = 8000
const MAX_ESTIMATED_FILL = 0.97
const NOT_STARTED = -1

export function formatClock(ms: number | null): string {
  if (ms === null) return '–'
  return formatTime(ms)
    .replace(/^00:/, '')
    .replace(/^0(?=\d:)/, '')
}

export function formatGap(ms: number): string {
  return `+${(Math.floor(ms) / 1000).toFixed(3)}`
}

export function getFastest(durations: (number | null)[]): number | null {
  const recorded = durations.filter(duration => duration !== null)
  return recorded.length > 0 ? Math.min(...recorded) : null
}

export function getTone(
  duration: number | null,
  best: number | null,
  personalBest: number | null = null
): Tone {
  if (duration === null || best === null) return 'open'
  if (duration === best) return 'best'
  if (personalBest !== null && duration < personalBest) return 'personal'
  return 'regular'
}

function getTones(durations: (number | null)[], best: number | null): Tone[] {
  let personalBest: number | null = null
  return durations.map(duration => {
    const tone = getTone(duration, best, personalBest)
    personalBest = getFastest([personalBest, duration])
    return tone
  })
}

function getPosition({ chug, splits }: BroadcastSeat): number {
  const last = Math.max(0, ...Object.keys(splits).map(Number))
  return last === 0 && chug === null ? NOT_STARTED : last
}

function getCrossing(seat: BroadcastSeat, position: number): number | null {
  return (position === 0 ? seat.chug : seat.splits[position]) ?? null
}

function getDuration(
  seat: BroadcastSeat,
  from: number,
  to: number
): number | null {
  const start = getCrossing(seat, from)
  const end = getCrossing(seat, to)
  return start === null || end === null ? null : end - start
}

export function compareSeats(a: BroadcastSeat, b: BroadcastSeat): number {
  const position = getPosition(a)
  return (
    getPosition(b) - position ||
    (getCrossing(a, position) ?? 0) - (getCrossing(b, position) ?? 0)
  )
}

export function getGap(
  leader: BroadcastSeat,
  chaser: BroadcastSeat,
  elapsed: number
): number {
  const position = getPosition(chaser)
  if (position === NOT_STARTED)
    return leader.chug === null ? 0 : Math.max(0, elapsed - leader.chug)
  const leaderCrossing = getCrossing(leader, position)
  const chaserCrossing = getCrossing(chaser, position)
  const recorded =
    leaderCrossing === null || chaserCrossing === null
      ? 0
      : chaserCrossing - leaderCrossing
  const next = getCrossing(leader, position + 1)
  return next === null ? recorded : Math.max(recorded, elapsed - next)
}

function getSectorLengths(track: Track | undefined, sectors: number) {
  const measured = sectorLengths(track?.metadata?.route ?? [])
  const isUsable = measured.length === sectors && measured.every(n => n > 0)
  return isUsable ? measured : Array<number>(sectors).fill(1)
}

function getSectorEstimates(
  track: Track | undefined,
  laps: number,
  lengths: number[]
) {
  const lap = track?.authorMedalMs
    ? track.authorMedalMs / laps
    : lengths.length * FALLBACK_SECTOR_MS
  const total = lengths.reduce((sum, length) => sum + length, 0)
  return lengths.map(length => (lap * length) / total)
}

function estimateFill(elapsed: number, estimate: number): number {
  const progress = Math.max(0, elapsed) / estimate
  return MAX_ESTIMATED_FILL * (1 - Math.exp(-progress / MAX_ESTIMATED_FILL))
}

type RecordedLap = {
  duration: number | null
  sectors: (number | null)[]
}

function getRecordedLaps(
  seat: BroadcastSeat,
  { laps, sectors }: BroadcastTiming
): RecordedLap[] {
  return Array.from({ length: laps }, (_, lap) => {
    const start = lap * sectors
    return {
      duration: getDuration(seat, start, start + sectors),
      sectors: Array.from({ length: sectors }, (_, sector) =>
        getDuration(seat, start + sector, start + sector + 1)
      ),
    }
  })
}

type RaceBests = {
  lap: number | null
  sectors: (number | null)[]
  lapSectors: (number | null)[][]
}

function getRaceBests(
  recorded: RecordedLap[][],
  { laps, sectors }: BroadcastTiming
): RaceBests {
  const lapSectors = Array.from({ length: laps }, (_, lap) =>
    Array.from({ length: sectors }, (_, sector) =>
      getFastest(recorded.map(own => own[lap].sectors[sector]))
    )
  )
  return {
    lap: getFastest(recorded.flat().map(lap => lap.duration)),
    sectors: Array.from({ length: sectors }, (_, sector) =>
      getFastest(lapSectors.map(lap => lap[sector]))
    ),
    lapSectors,
  }
}

type SeatContext = {
  elapsed: number
  hasStarted: boolean
  hasClock: boolean
  bests: RaceBests
  lengths: number[]
  estimates: number[]
}

function getLapsProgress(
  seat: BroadcastSeat,
  laps: RecordedLap[],
  { elapsed, hasStarted, hasClock, bests, lengths, estimates }: SeatContext
): LapProgress[] {
  const position = getPosition(seat)
  const currentLap = Math.floor(position / lengths.length)
  const lapStart =
    position === NOT_STARTED
      ? null
      : getCrossing(seat, currentLap * lengths.length)

  function getFill(lap: number, sector: number): number {
    const index = lap * lengths.length + sector
    if (index < position) return 1
    if (index > position || !hasStarted) return 0
    const since = Math.max(getCrossing(seat, index) ?? 0, seat.respawn ?? 0)
    return estimateFill(elapsed - since, estimates[sector])
  }

  const lapTones = getTones(
    laps.map(lap => lap.duration),
    bests.lap
  )
  const sectorTones = bests.sectors.map((best, sector) =>
    getTones(
      laps.map(lap => lap.sectors[sector]),
      best
    )
  )

  return laps.map((own, lap) => {
    const isCurrentLap = hasClock && lap === currentLap && lapStart !== null
    return {
      duration: isCurrentLap ? Math.max(0, elapsed - lapStart) : own.duration,
      tone: lapTones[lap],
      sectors: own.sectors.map((duration, sector) => {
        const fill = getFill(lap, sector)
        const isUntimed = fill === 1 && duration === null
        return {
          duration,
          tone: isUntimed ? 'regular' : sectorTones[sector][lap],
          length: lengths[sector],
          fill,
          isSlower:
            duration !== null && duration !== bests.lapSectors[lap][sector],
        }
      }),
    }
  })
}

type ProgressOptions = {
  track: Track | undefined
  hasClock: boolean
  chugs: (number | null)[]
}

export function getRaceProgress(
  timing: BroadcastTiming,
  { track, hasClock, chugs }: ProgressOptions
): SeatProgress[] {
  const { seats, laps, sectors, elapsed } = timing
  const hasStarted = hasClock || seats.some(seat => seat.finish !== null)
  const lengths = getSectorLengths(track, sectors)
  const estimates = getSectorEstimates(track, laps, lengths)
  const recorded = seats.map(seat => getRecordedLaps(seat, timing))
  const bests = getRaceBests(recorded, timing)
  const bestChug = getFastest(chugs)

  return seats.map((seat, index) => {
    const chug = chugs[index]
    const isWaiting = hasStarted && getPosition(seat) <= 0
    return {
      chug: {
        duration: chug ?? (isWaiting ? elapsed : null),
        tone: getTone(chug, bestChug),
      },
      laps: getLapsProgress(seat, recorded[index], {
        elapsed,
        hasStarted,
        hasClock,
        bests,
        lengths,
        estimates,
      }),
    }
  })
}
