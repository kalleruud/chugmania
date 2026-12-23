import type { EntryRef } from '@common/models/activeEntry'
import type {
  TournamentDetails,
  TournamentSchedule,
} from '@common/models/tournament'
import { getSessionQueue } from '@common/utils/activeEntry'
import { pendingMatches } from '@common/utils/tournament'
import TimeEntrySource from '../../../database/sources/timeEntry.source'
import TrackSource from '../../../database/sources/track.source'

// Measured in the 2022–2025 Chugmania World Championships.
const EARLY_GAP_MS = 108_000
const LATE_GAP_MS = 204_000
const SLOWDOWN_START = 35
const SLOWDOWN_END = 55
const MAX_GAP_MS = 6 * 60_000
const RACE_TO_AUTHOR_MEDAL = 1.2
const DEFAULT_RACE_MS = 2 * 60_000

const PACE_GAPS = 10
const MIN_PACE_GAPS = 5
const PACE_REACH = 15
const USUAL_PACE_WEIGHT = 5

function usualGap(position: number): number {
  const slowdown = Math.min(
    1,
    Math.max(0, position - SLOWDOWN_START) / (SLOWDOWN_END - SLOWDOWN_START)
  )
  return EARLY_GAP_MS + slowdown * (LATE_GAP_MS - EARLY_GAP_MS)
}

function raceTime(track: string | null): number {
  if (!track) return DEFAULT_RACE_MS
  const medianLap = TimeEntrySource.findMedianDuration(track)
  if (medianLap) return medianLap
  const authorMedal = TrackSource.getActiveById(track)?.authorMedalMs
  return authorMedal ? authorMedal * RACE_TO_AUTHOR_MEDAL : DEFAULT_RACE_MS
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0)
}

export function tournamentSchedule(
  details: TournamentDetails,
  date: Date,
  pinned?: EntryRef
): TournamentSchedule | null {
  const tieBreakers = details.tieBreakers.filter(
    lap => lap.required || lap.id === pinned?.id
  )
  const { now, next } = getSessionQueue(
    details.config.session,
    details.matches,
    tieBreakers,
    { ...details, tieBreakers },
    pinned
  )
  const hasLaps = next.some(({ kind }) => kind === 'timeEntry')
  const live = hasLaps ? [now, ...next] : [now]
  const queue = [
    ...new Set([
      ...live.flatMap(queued => queued?.entry ?? []),
      ...pendingMatches(details.matches),
    ]),
  ]
  if (!queue.length) return null

  const raceTimes = new Map<string | null, number>()
  const race = (track: string | null) => {
    const time = raceTimes.get(track) ?? raceTime(track)
    raceTimes.set(track, time)
    return time
  }

  const results = [...details.matches, ...details.tieBreakers]
    .filter(entry => entry.status === 'completed')
    .map(({ track, updatedAt, createdAt }) => ({
      track,
      at: Number(updatedAt ?? createdAt),
    }))
    .toSorted((a, b) => a.at - b.at)
  const gaps = results
    .slice(1)
    .map(({ track, at }, index) => ({
      gap: Math.max(0, at - results[index].at - race(track)),
      usual: usualGap(index + 2),
    }))
    .filter(({ gap }) => gap <= MAX_GAP_MS)
    .slice(-PACE_GAPS)
  const measured = sum(gaps.map(({ gap }) => gap))
  const usual = sum(gaps.map(({ usual }) => usual))
  const weight = USUAL_PACE_WEIGHT * usualGap(results.length)
  const pace = (weight + measured) / (weight + usual)

  const startsAt: TournamentSchedule['startsAt'] = {}
  let lateAfter = details.status === 'draft' ? date.getTime() : undefined
  let endsAt = results.at(-1)?.at ?? date.getTime()
  queue.forEach(({ id, track }, index) => {
    const position = results.length + index + 1
    const gap = position > 1 ? usualGap(position) : 0
    const start = endsAt + (index < PACE_REACH ? pace * gap : gap)
    startsAt[id] = start
    endsAt = start + race(track)
    lateAfter ??= endsAt
  })

  return {
    startsAt,
    lateAfter: lateAfter ?? endsAt,
    endsAt,
    pace:
      gaps.length >= MIN_PACE_GAPS
        ? { gap: measured / gaps.length, usual: usual / gaps.length }
        : null,
  }
}
