import {
  ACHIEVEMENT_TYPES,
  EMPTY_STATS,
  getAchievementProgress,
  isAchieved,
  type AchievementSnapshot,
  type AchievementStats,
  type AchievementType,
  type EarnedAchievement,
} from '@common/models/achievement'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import type { TournamentDetails } from '@common/models/tournament'
import { getUserFullName } from '@common/models/user'
import { getWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset } from '@common/utils/tournament'
import SessionSource from '../../database/sources/session.source'
import TrackSource from '../../database/sources/track.source'
import UserSource from '../../database/sources/user.source'
import { broadcast } from '../server'
import MatchManager from './match.manager'
import TimeEntryManager from './timeEntry.manager'
import TournamentManager from './tournament/tournament.manager'

const CMWC_NAME = /^Chugmania World Championship \d{4}$/i
const NOOB_MATCHES = 5
const MIN_TRACK_PLAYERS = 10

type Held = Map<string, Set<AchievementType>>

function getUserName(id: string) {
  const user = UserSource.getActiveById(id)
  return user ? getUserFullName(user) : ''
}

function key({ user, type }: EarnedAchievement) {
  return `${user}:${type}`
}

function increment(map: Map<string, number>, user: string, by = 1) {
  map.set(user, (map.get(user) ?? 0) + by)
}

function awardAll(held: Held, users: string[], type: AchievementType) {
  for (const user of users) held.get(user)?.add(type)
}

function extremes(values: Map<string, number>, pick: 'min' | 'max') {
  if (values.size === 0) return []
  const all = [...values.values()]
  const target = pick === 'min' ? Math.min(...all) : Math.max(...all)
  return [...values].filter(([, v]) => v === target).map(([user]) => user)
}

function matchPlayers(match: Match, active: Set<string>): string[] {
  return [match.user1, match.user2].filter(
    (user): user is string => !!user && active.has(user)
  )
}

function countResults(
  stats: Map<string, AchievementStats>,
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  for (const entry of entries)
    if (entry.user && (entry.duration ?? 0) > 0)
      stat(stats, entry.user).results++
  for (const match of matches) {
    const seats: [string | null, number | null][] = [
      [match.user1, match.user1DurationMs],
      [match.user2, match.user2DurationMs],
    ]
    for (const [user, duration] of seats)
      if (user && active.has(user) && (!match.webhookCapture || duration))
        stat(stats, user).results++
  }
}

function awardMatchRecord(held: Held, matches: Match[], active: Set<string>) {
  const played = new Map<string, number>()
  const wins = new Map<string, number>()
  for (const match of matches)
    for (const user of matchPlayers(match, active)) {
      increment(played, user)
      if (match.winner === user) increment(wins, user)
    }
  awardAll(
    held,
    [...held.keys()].filter(user => (played.get(user) ?? 0) < NOOB_MATCHES),
    'noob'
  )
  const ratios = new Map<string, number>()
  for (const [user, count] of played)
    if (count >= NOOB_MATCHES) ratios.set(user, (wins.get(user) ?? 0) / count)
  awardAll(held, extremes(ratios, 'min'), 'lance_stroll')
}

function tournamentWinners(details: TournamentDetails, active: Set<string>) {
  return details.standings
    .filter(row => row.rank === 1 && active.has(row.user))
    .map(row => row.user)
}

function awardTournaments(
  held: Held,
  stats: Map<string, AchievementStats>,
  active: Set<string>
) {
  const tournaments = TournamentManager.getAllTournaments().filter(
    t => t.completed && !t.cancelled
  )
  const sessions = new Map(SessionSource.getActive().map(s => [s.id, s]))
  const championships = tournaments
    .map(tournament => ({
      tournament,
      session: sessions.get(tournament.config.session),
    }))
    .filter(({ session }) => session && CMWC_NAME.test(session.name))
    .toSorted(
      (a, b) =>
        (a.session?.date?.getTime() ?? 0) - (b.session?.date?.getTime() ?? 0)
    )
  const wins = new Map<string, number>()
  for (const { tournament } of championships)
    for (const user of tournamentWinners(tournament, active)) {
      stat(stats, user).cmwcWins++
      increment(wins, user)
    }
  awardAll(held, extremes(wins, 'max'), 'royal_world_champion')
  const latest = championships.at(-1)?.tournament
  if (latest)
    for (const user of tournamentWinners(latest, active))
      stat(stats, user).latestCmwcWins++
}

function getTrackBests(
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  const bests = new Map<string, Map<string, number>>()
  const record = (
    track: string | null,
    user: string | null,
    duration: number | null
  ) => {
    if (!track || !user || !active.has(user)) return
    if (!duration || duration <= 0) return
    const trackBests = bests.get(track) ?? new Map<string, number>()
    trackBests.set(user, Math.min(trackBests.get(user) ?? duration, duration))
    bests.set(track, trackBests)
  }
  for (const entry of entries) record(entry.track, entry.user, entry.duration)
  for (const match of matches)
    record(match.track, match.winner, getWinnerDuration(match, match.winner))
  const activeTracks = TrackSource.getActiveIds()
  return [...bests].filter(
    ([track, times]) =>
      activeTracks.has(track) && times.size > MIN_TRACK_PLAYERS
  )
}

function countPodiums(
  stats: Map<string, AchievementStats>,
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  const tracks = getTrackBests(entries, matches, active)
  for (const [, bests] of tracks) {
    const durations = [...bests.values()]
    for (const [user, duration] of bests) {
      const position = durations.filter(d => d < duration).length + 1
      const userStats = stat(stats, user)
      if (position <= 5) userStats.top5++
      if (position <= 3) userStats.top3++
      if (position === 1) userStats.top1++
    }
  }
  return tracks.length
}

function stat(stats: Map<string, AchievementStats>, user: string) {
  const existing = stats.get(user)
  if (existing) return existing
  const created = { ...EMPTY_STATS }
  stats.set(user, created)
  return created
}

export default class AchievementManager {
  private static snapshot: AchievementSnapshot = {
    earned: [],
    stats: {},
    eligibleTracks: 0,
  }

  static getAchievements(): AchievementSnapshot {
    return AchievementManager.snapshot
  }

  static async initialize(): Promise<void> {
    AchievementManager.snapshot = await AchievementManager.evaluate()
  }

  static async publish(): Promise<void> {
    const next = await AchievementManager.evaluate()
    const previous = new Set(AchievementManager.snapshot.earned.map(key))
    const granted = next.earned.filter(a => !previous.has(key(a)))
    AchievementManager.snapshot = next
    broadcast('all_achievements', next)
    if (granted.length > 0)
      broadcast(
        'achievement_unlocked',
        granted.map(a => ({
          ...a,
          name: getUserName(a.user),
        }))
      )
  }

  private static async evaluate(): Promise<AchievementSnapshot> {
    const users = UserSource.getActiveIds()
    const active = new Set(users)
    const [allEntries, allMatches] = await Promise.all([
      TimeEntryManager.getAllTimeEntries(),
      MatchManager.getAllMatches(),
    ])
    const entries = allEntries.filter(
      e => e.status === 'completed' && !!e.user && active.has(e.user)
    )
    const matches = allMatches.filter(
      m => m.status === 'completed' && !isInactiveFinalReset(m)
    )
    const held: Held = new Map(users.map(user => [user, new Set()]))
    const stats = new Map<string, AchievementStats>()
    countResults(stats, entries, matches, active)
    const eligibleTracks = countPodiums(stats, entries, matches, active)
    awardMatchRecord(held, matches, active)
    awardTournaments(held, stats, active)
    for (const user of users)
      for (const type of ACHIEVEMENT_TYPES) {
        const progress = getAchievementProgress(
          type,
          stats.get(user) ?? EMPTY_STATS,
          eligibleTracks
        )
        if (progress && isAchieved(progress)) held.get(user)?.add(type)
      }
    return {
      earned: [...held].flatMap(([user, types]) =>
        [...types].map(type => ({ user, type }))
      ),
      stats: Object.fromEntries(stats),
      eligibleTracks,
    }
  }
}
