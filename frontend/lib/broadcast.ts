import { sectorLengths } from '@/lib/minimap'
import loc from '@common/locale/locales'
import type { MatchBroadcast } from '@common/models/match'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { formatTime } from '@common/utils/time'

export function clock(ms: number | null) {
  if (ms === null) return '–'
  return formatTime(ms)
    .replace(/^00:/, '')
    .replace(/^0(?=\d:)/, '')
}

const fallbackSectorMs = 8000
const maxEstimatedFill = 0.97

export function race(
  data: MatchBroadcast,
  track: Track | undefined,
  users: UserInfo[],
  elapsed: number
) {
  const { match } = data
  const measured = sectorLengths(track?.metadata?.route ?? [])
  const lengths =
    measured.length === data.sectors && measured.every(n => n > 0)
      ? measured
      : Array<number>(data.sectors).fill(1)
  const total = lengths.reduce((a, b) => a + b, 0)
  const players = [match.user1, match.user2]
  const cancelled = match.status === 'cancelled'
  const recorded = data.seats.findIndex(s => s.finish !== null)
  const [left, right] = data.seats
  const tied = left.finish !== null && left.finish === right.finish
  let winner = recorded
  if (tied) winner = -1
  if (match.status === 'completed' || match.tournament?.awarded)
    winner = match.winner ? players.indexOf(match.winner) : -1
  if (cancelled && !match.tournament?.awarded) winner = -1
  const finished = winner >= 0 || match.status === 'completed' || tied
  const running = data.running
  const resulted =
    match.status === 'completed' &&
    (match.user1DurationMs !== null || match.user2DurationMs !== null)
  const halted =
    data.ended && recorded < 0 && winner < 0 && !cancelled && !resulted
  const aborted = halted && !data.pending
  const stopped = halted && !finished
  const clocked = running || stopped
  const best = lengths.map(() => Infinity)
  const lapTime = track?.authorMedalMs
    ? track.authorMedalMs / data.laps
    : data.sectors * fallbackSectorMs
  const checkpoints = data.seats.map(s =>
    Number(Object.keys(s.splits).at(-1) ?? 0)
  )
  const racers = data.seats.map(({ chug, splits, finish, respawn }, side) => {
    const id = players[side]
    const user = users.find(u => u.id === id)
    const slot = side ? match.tournament?.slot2 : match.tournament?.slot1
    const name = user?.firstName ?? ''
    const surname = user
      ? (user.lastName ?? '')
      : slot || loc.no.match.unknownUser
    const short = user?.shortName ?? (surname || name)
    const personal = lengths.map(() => Infinity)
    let personalLap = Infinity
    const last = checkpoints[side]
    const latest = splits[last] ?? chug ?? 0
    const since = Math.max(latest, respawn ?? 0)
    const moving = last > 0 || chug !== null
    const active = Math.floor(last / data.sectors)
    const laps = Array.from({ length: data.laps }, (_, lap) => {
      const offset = lap * data.sectors
      const begin = offset === 0 ? chug : splits[offset]
      const end = splits[offset + data.sectors]
      let ms = null
      if (begin != null && end != null) ms = end - begin
      else if (begin != null && clocked && active === lap)
        ms = Math.max(0, elapsed - begin)
      const sectors = lengths.map((length, i) => {
        const index = offset + i
        const from = index === 0 ? chug : splits[index]
        const to = splits[index + 1]
        const value = from != null && to != null ? to - from : null
        let fraction = index < last ? 1 : 0
        if (index === last && moving && (clocked || recorded >= 0)) {
          const estimate = (lapTime * length) / total
          const progress = Math.max(0, elapsed - since) / estimate
          fraction =
            maxEstimatedFill * (1 - Math.exp(-progress / maxEstimatedFill))
        }
        const improved =
          value !== null && personal[i] !== Infinity && value < personal[i]
        if (value !== null) {
          personal[i] = Math.min(personal[i], value)
          best[i] = Math.min(best[i], value)
        }
        return { value, improved, fraction, length }
      })
      const live = end == null
      const improved =
        !live && ms !== null && personalLap !== Infinity && ms < personalLap
      if (!live && ms !== null) personalLap = Math.min(personalLap, ms)
      return { ms, sectors, live, improved }
    })
    const stored = side ? match.user2DurationMs : match.user1DurationMs
    const storedChug = side
      ? match.user2ChugDurationMs
      : match.user1ChugDurationMs
    const throttle = match.status === 'completed' ? (storedChug ?? chug) : chug
    let time: number | null = null
    if (winner === side) time = stored ?? finish ?? match.duration
    else if (winner < 0 && match.status === 'completed') time = stored
    else if (winner < 0 && finish !== null) time = finish
    else if (winner < 0 && !cancelled && !match.webhookCapture) time = stored
    return {
      name,
      surname,
      short,
      side,
      laps,
      time,
      chug: throttle ?? (!last && (clocked || recorded >= 0) ? elapsed : null),
      last,
      latest,
      throttle,
      splits,
    }
  })
  let leader = winner
  if (clocked) leader = leading(racers[0], racers[1]) ?? winner
  const gap =
    clocked && leader >= 0
      ? interval(racers[leader], racers[1 - leader], elapsed)
      : 0
  const bestLap = Math.min(
    ...racers.flatMap(racer =>
      racer.laps.flatMap(({ ms, live }) => (ms !== null && !live ? [ms] : []))
    )
  )
  const bestChug = Math.min(
    ...racers.flatMap(({ throttle }) => (throttle === null ? [] : [throttle]))
  )
  const bestTime = Math.min(
    ...racers.flatMap(({ time }) => (time ? [time] : []))
  )
  return {
    racers,
    gap,
    best,
    bestLap,
    bestChug,
    bestTime,
    leader,
    finished,
    running,
    stopped,
    aborted,
    raced: recorded >= 0,
  }
}

type Position = {
  last: number
  latest: number
  throttle: number | null
  splits: Partial<Record<number, number>>
}

function interval(first: Position, second: Position, elapsed: number) {
  const passed = (racer: Position, at: number) =>
    (at ? racer.splits[at] : racer.throttle) ?? undefined
  const reached = second.last > 0 || second.throttle !== null
  const shared = reached ? passed(first, second.last) : undefined
  let gap = shared === undefined ? 0 : second.latest - shared
  const ahead = passed(first, reached ? second.last + 1 : 0)
  if (ahead !== undefined) gap = Math.max(gap, elapsed - ahead)
  return gap
}

function leading(left: Position, right: Position) {
  if (left.last !== right.last) return left.last > right.last ? 0 : 1
  const started = left.throttle !== null
  if (!left.last && started !== (right.throttle !== null))
    return started ? 0 : 1
  if (left.latest !== right.latest) return left.latest < right.latest ? 0 : 1
  return undefined
}

export type Racer = ReturnType<typeof race>['racers'][number]
