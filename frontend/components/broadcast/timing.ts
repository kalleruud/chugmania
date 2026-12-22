import { sectorLengths } from '@/lib/minimap'
import type { Match, MatchBroadcast } from '@common/models/match'
import type { Track } from '@common/models/track'
import type { UserInfo } from '@common/models/user'
import { formatTime } from '@common/utils/time'

export function clock(ms: number | null) {
  if (ms === null) return '–'
  return formatTime(ms)
    .replace(/^00:/, '')
    .replace(/^0(?=\d:)/, '')
}

export function race(
  match: Match,
  data: MatchBroadcast,
  track: Track | undefined,
  users: UserInfo[],
  elapsed: number
) {
  const measured = sectorLengths(track?.metadata?.route ?? [])
  const lengths =
    measured.length === data.sectors && measured.every(n => n > 0)
      ? measured
      : Array<number>(data.sectors).fill(1)
  const total = lengths.reduce((a, b) => a + b, 0)
  const players = [match.user1, match.user2]
  const recorded = data.seats.findIndex(s => s.finish !== null)
  let winner = recorded
  if (match.status === 'completed' || match.tournament?.awarded)
    winner = match.winner ? players.indexOf(match.winner) : -1
  if (match.status === 'cancelled' && !match.tournament?.awarded) winner = -1
  const finished = winner >= 0 || match.status === 'completed'
  const best = lengths.map(() => Infinity)
  const checkpoints = data.seats.map(s =>
    Number(Object.keys(s.splits).at(-1) ?? 0)
  )
  const racers = data.seats.map(({ chug, splits, finish }, side) => {
    const id = players[side]
    const user = users.find(u => u.id === id)
    const slot = side ? match.tournament?.slot2 : match.tournament?.slot1
    const surname = user?.lastName || user?.firstName || slot || 'Ukjent'
    const name = user?.lastName ? user.firstName : ''
    const start = chug ?? 0
    const personal = lengths.map(() => Infinity)
    const last = checkpoints[side]
    const latest = splits[last] ?? start
    const fallbackSectorMs = 8000
    const lapTime =
      (track?.authorMedalMs || data.sectors * fallbackSectorMs * data.laps) /
      data.laps
    const laps = Array.from({ length: data.laps }, (_, lap) => {
      const offset = lap * data.sectors
      const begin = offset === 0 ? start : splits[offset]
      const end = splits[offset + data.sectors]
      let ms = null
      if (begin != null && end != null) ms = end - begin
      else if (begin != null && data.running && (chug !== null || last > 0))
        ms = Math.max(0, elapsed - begin)
      const sectors = lengths.map((length, i) => {
        const index = offset + i
        const from = index === 0 ? start : splits[index]
        const to = splits[index + 1]
        const value = from != null && to != null ? to - from : null
        let fraction = index < last ? 1 : 0
        if (
          index === last &&
          (last || chug !== null) &&
          (data.running || recorded >= 0)
        ) {
          const estimate = (lapTime * length) / total
          fraction = Math.min(0.96, Math.max(0, (elapsed - latest) / estimate))
        }
        const improved =
          value !== null && personal[i] !== Infinity && value < personal[i]
        if (value !== null) {
          personal[i] = Math.min(personal[i], value)
          best[i] = Math.min(best[i], value)
        }
        return { value, improved, fraction, length }
      })
      return { ms, sectors }
    })
    const stored = side ? match.user2DurationMs : match.user1DurationMs
    let time: number | null = data.running ? elapsed : null
    if (winner === side) time = stored ?? finish ?? match.duration
    if (match.status === 'planned') time = 0
    const other = data.seats[1 - side]
    const rival = last ? other.splits[last] : other.chug
    const gap =
      checkpoints[0] === checkpoints[1] &&
      rival != null &&
      (last || chug !== null)
        ? latest - rival
        : 0
    return {
      name,
      surname,
      side,
      laps,
      time,
      gap,
      chug: chug ?? (data.running && !last ? elapsed : null),
      last,
      latest,
      started: chug !== null,
    }
  })
  let leader = winner
  if (data.running) leader = leading(racers[0], racers[1]) ?? winner
  return { racers, best, leader, finished }
}

function leading(
  left: { last: number; latest: number; started: boolean },
  right: { last: number; latest: number; started: boolean }
) {
  if (left.last !== right.last) return left.last > right.last ? 0 : 1
  if (!left.last && left.started !== right.started) return left.started ? 0 : 1
  if (left.latest !== right.latest) return left.latest < right.latest ? 0 : 1
  return undefined
}
export type Racer = ReturnType<typeof race>['racers'][number]
