import {
  ENTRY_THRESHOLDS,
  type AchievementSnapshot,
  type AchievementType,
  type EarnedAchievement,
  type UserAchievement,
} from '@common/models/achievement'
import type { Match } from '@common/models/match'
import type { TimeEntry } from '@common/models/timeEntry'
import type { TournamentDetails } from '@common/models/tournament'
import { getWinnerDuration } from '@common/utils/bests'
import { isInactiveFinalReset } from '@common/utils/tournament'
import AchievementSource from '../../database/sources/achievement.source'
import { broadcast } from '../server'
import MatchManager from './match.manager'
import TimeEntryManager from './timeEntry.manager'
import TournamentManager from './tournament/tournament.manager'

const CMWC_NAME = /^Chugmania World Championship \d{4}$/i
const NOOB_MATCHES = 5
const MIN_TRACK_PLAYERS = 10

type Held = Map<string, Set<AchievementType>>

function key(user: string, type: AchievementType) {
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

function countEntries(
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  const counts = new Map<string, number>()
  for (const entry of entries)
    if (entry.user && (entry.duration ?? 0) > 0) increment(counts, entry.user)
  for (const match of matches) {
    const seats: [string | null, number | null][] = [
      [match.user1, match.user1DurationMs],
      [match.user2, match.user2DurationMs],
    ]
    for (const [user, duration] of seats)
      if (user && active.has(user) && (!match.webhookCapture || duration))
        increment(counts, user)
  }
  return counts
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

function awardTournaments(held: Held, active: Set<string>) {
  const tournaments = TournamentManager.getAllTournaments().filter(
    t => t.completed && !t.cancelled
  )
  const wins = new Map<string, number>()
  for (const tournament of tournaments)
    for (const user of tournamentWinners(tournament, active))
      increment(wins, user)
  awardAll(held, extremes(wins, 'max'), 'royal_world_champion')

  const sessions = new Map(AchievementSource.getSessions().map(s => [s.id, s]))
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
  for (const { tournament } of championships)
    awardAll(held, tournamentWinners(tournament, active), 'hall_of_chug')
  const latest = championships.at(-1)?.tournament
  if (latest)
    awardAll(held, tournamentWinners(latest, active), 'world_champion')
}

function getTrackBests(
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  const players = new Map<string, Set<string>>()
  const bests = new Map<string, Map<string, number>>()
  const record = (
    track: string | null,
    user: string | null,
    duration: number | null
  ) => {
    if (!track || !user || !active.has(user)) return
    players.set(track, (players.get(track) ?? new Set()).add(user))
    if (!duration) return
    const trackBests = bests.get(track) ?? new Map<string, number>()
    trackBests.set(user, Math.min(trackBests.get(user) ?? duration, duration))
    bests.set(track, trackBests)
  }
  for (const entry of entries) record(entry.track, entry.user, entry.duration)
  for (const match of matches) {
    for (const user of matchPlayers(match, active))
      record(match.track, user, null)
    record(match.track, match.winner, getWinnerDuration(match, match.winner))
  }
  return [...bests].filter(
    ([track]) => (players.get(track)?.size ?? 0) > MIN_TRACK_PLAYERS
  )
}

function awardTracks(
  held: Held,
  entries: TimeEntry[],
  matches: Match[],
  active: Set<string>
) {
  const tracks = getTrackBests(entries, matches, active)
  const podiums = new Map<number, Map<string, number>>([
    [1, new Map()],
    [3, new Map()],
    [5, new Map()],
  ])
  for (const [, bests] of tracks) {
    const durations = [...bests.values()]
    for (const [user, duration] of bests) {
      const position = durations.filter(d => d < duration).length + 1
      for (const [limit, counts] of podiums)
        if (position <= limit) increment(counts, user)
    }
  }
  const count = (limit: number, user: string) =>
    podiums.get(limit)?.get(user) ?? 0
  for (const user of held.keys()) {
    const awards: [AchievementType, boolean][] = [
      ['kimi_chugonelli', count(5, user) >= 1],
      ['charles_lechug', count(3, user) >= 2],
      ['fernando_chuglonso', count(3, user) >= 3],
      ['chug_norris', count(1, user) >= 3],
      [
        'max_chugstappen',
        tracks.length > 0 && count(1, user) === tracks.length,
      ],
    ]
    for (const [type, earned] of awards) if (earned) held.get(user)?.add(type)
  }
}

function toEarned(row: UserAchievement): EarnedAchievement {
  return {
    user: row.user,
    type: row.achievement,
    earnedAt: row.earnedAt.getTime(),
  }
}

export default class AchievementManager {
  static async getAchievements(): Promise<AchievementSnapshot> {
    const { entries, matches, active } = await AchievementManager.load()
    return AchievementManager.snapshot(countEntries(entries, matches, active))
  }

  static async publish(): Promise<void> {
    const { held, entryCounts } = await AchievementManager.evaluate()
    const stored = AchievementSource.getAll()
    AchievementSource.revoke(
      stored.filter(a => !held.get(a.user)?.has(a.achievement)).map(a => a.id)
    )
    const storedKeys = new Set(stored.map(a => key(a.user, a.achievement)))
    const granted = AchievementSource.grant(
      [...held].flatMap(([user, types]) =>
        [...types]
          .filter(type => !storedKeys.has(key(user, type)))
          .map(achievement => ({ user, achievement }))
      )
    )
    broadcast('all_achievements', AchievementManager.snapshot(entryCounts))
    if (granted.length > 0)
      broadcast(
        'achievement_unlocked',
        granted.map(row => ({
          ...toEarned(row),
          name: AchievementSource.getUserName(row.user),
        }))
      )
  }

  private static snapshot(
    entryCounts: Map<string, number>
  ): AchievementSnapshot {
    return {
      earned: AchievementSource.getAll().map(toEarned),
      entryCounts: Object.fromEntries(entryCounts),
    }
  }

  private static async load() {
    const users = AchievementSource.getActiveUserIds()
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
    return { users, active, entries, matches }
  }

  private static async evaluate() {
    const { users, active, entries, matches } = await AchievementManager.load()
    const held: Held = new Map(users.map(user => [user, new Set()]))
    const entryCounts = countEntries(entries, matches, active)
    for (const { type, threshold } of ENTRY_THRESHOLDS)
      awardAll(
        held,
        users.filter(user => (entryCounts.get(user) ?? 0) >= threshold),
        type
      )
    awardMatchRecord(held, matches, active)
    awardTournaments(held, active)
    awardTracks(held, entries, matches, active)
    return { held, entryCounts }
  }
}
