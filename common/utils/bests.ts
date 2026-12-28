import type { Match } from '../models/match'
import type { TimeEntry } from '../models/timeEntry'

export type BestKind = 'global' | 'personal'

export type Bests = {
  lap: { global: Map<string, number>; personal: Map<string, number> }
  chug: { global?: number; personal: Map<string, number> }
}

type Result = {
  user: string | null
  track: string | null
  durationMs: number | null
  chugDurationMs: number | null
  status: TimeEntry['status']
}

function setMin(map: Map<string, number>, key: string, value: number) {
  const current = map.get(key)
  if (current === undefined || value < current) map.set(key, value)
}

export function getWinnerDuration(
  match: Match,
  user: string | null
): number | null {
  if (!user || match.winner !== user) return null
  return match.user1 === user ? match.user1DurationMs : match.user2DurationMs
}

export function hasDuration(match: Match): boolean {
  return match.user1DurationMs !== null || match.user2DurationMs !== null
}

function getResults(timeEntries: TimeEntry[], matches: Match[]): Result[] {
  return [
    ...timeEntries.map(entry => ({
      user: entry.user,
      track: entry.track,
      durationMs: entry.duration,
      chugDurationMs: entry.chugDurationMs,
      status: entry.status,
    })),
    ...matches.flatMap(match => [
      {
        user: match.user1,
        track: match.track,
        durationMs: getWinnerDuration(match, match.user1),
        chugDurationMs: match.user1ChugDurationMs,
        status: match.status,
      },
      {
        user: match.user2,
        track: match.track,
        durationMs: getWinnerDuration(match, match.user2),
        chugDurationMs: match.user2ChugDurationMs,
        status: match.status,
      },
    ]),
  ]
}

export function getBests(timeEntries: TimeEntry[], matches: Match[]): Bests {
  const bests: Bests = {
    lap: { global: new Map(), personal: new Map() },
    chug: { personal: new Map() },
  }
  for (const result of getResults(timeEntries, matches)) {
    if (result.status !== 'completed' || !result.user) continue
    if (result.track && result.durationMs) {
      setMin(bests.lap.global, result.track, result.durationMs)
      setMin(
        bests.lap.personal,
        `${result.user}:${result.track}`,
        result.durationMs
      )
    }
    if (result.chugDurationMs) {
      setMin(bests.chug.personal, result.user, result.chugDurationMs)
      if (
        bests.chug.global === undefined ||
        result.chugDurationMs < bests.chug.global
      )
        bests.chug.global = result.chugDurationMs
    }
  }
  return bests
}

function getBestKind(
  value: number | null | undefined,
  global: number | undefined,
  personal: number | undefined
): BestKind | undefined {
  if (!value) return undefined
  if (value === global) return 'global'
  if (value === personal) return 'personal'
  return undefined
}

export function getLapBest(
  bests: Bests,
  user: string | null,
  track: string | null,
  durationMs: number | null,
  status: TimeEntry['status']
): BestKind | undefined {
  if (!user || !track || status !== 'completed') return undefined
  return getBestKind(
    durationMs,
    bests.lap.global.get(track),
    bests.lap.personal.get(`${user}:${track}`)
  )
}

export function getChugBest(
  bests: Bests,
  user: string | null,
  chugDurationMs: number | null,
  status: TimeEntry['status']
): BestKind | undefined {
  if (!user || status !== 'completed') return undefined
  return getBestKind(
    chugDurationMs,
    bests.chug.global,
    bests.chug.personal.get(user)
  )
}
