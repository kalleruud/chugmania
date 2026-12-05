import type { userAchievements } from '../../backend/database/schema'

export type AchievementType =
  | 'noob'
  | 'royal_world_champion'
  | 'lance_stroll'
  | 'hall_of_chug'
  | 'world_champion'
  | 'kimi_chugonelli'
  | 'charles_lechug'
  | 'fernando_chuglonso'
  | 'chug_norris'
  | 'max_chugstappen'
  | 'chugger'
  | 'chugster'
  | 'chugtender'
  | 'chugmaniac'

export type AchievementGroup = 'cmwc' | 'tracks' | 'entries'

export const STANDALONE_ACHIEVEMENTS: AchievementType[] = [
  'noob',
  'royal_world_champion',
  'lance_stroll',
]

export const ACHIEVEMENT_GROUPS: Record<AchievementGroup, AchievementType[]> = {
  cmwc: ['hall_of_chug', 'world_champion'],
  tracks: [
    'kimi_chugonelli',
    'charles_lechug',
    'fernando_chuglonso',
    'chug_norris',
    'max_chugstappen',
  ],
  entries: ['chugger', 'chugster', 'chugtender', 'chugmaniac'],
}

export type AchievementStats = {
  results: number
  top5: number
  top3: number
  top1: number
  cmwcWins: number
  latestCmwcWins: number
}

export type AchievementProgress = { value: number; target: number }

type ProgressRule = (
  stats: AchievementStats,
  tracks: number
) => [number, number]

const PROGRESS_RULES: Partial<Record<AchievementType, ProgressRule>> = {
  hall_of_chug: s => [s.cmwcWins, 1],
  world_champion: s => [s.latestCmwcWins, 1],
  kimi_chugonelli: s => [s.top5, 1],
  charles_lechug: s => [s.top3, 2],
  fernando_chuglonso: s => [s.top3, 3],
  chug_norris: s => [s.top1, 3],
  max_chugstappen: (s, tracks) => [s.top1, tracks],
  chugger: s => [s.results, 20],
  chugster: s => [s.results, 50],
  chugtender: s => [s.results, 75],
  chugmaniac: s => [s.results, 100],
}

export const EMPTY_STATS: AchievementStats = {
  results: 0,
  top5: 0,
  top3: 0,
  top1: 0,
  cmwcWins: 0,
  latestCmwcWins: 0,
}

export function getAchievementProgress(
  type: AchievementType,
  stats: AchievementStats,
  eligibleTracks: number
): AchievementProgress | undefined {
  const rule = PROGRESS_RULES[type]
  if (!rule) return undefined
  const [value, target] = rule(stats, eligibleTracks)
  return { value: Math.min(value, target), target }
}

export function isAchieved(progress: AchievementProgress): boolean {
  return progress.target > 0 && progress.value >= progress.target
}

export type UserAchievement = typeof userAchievements.$inferSelect

export type EarnedAchievement = {
  user: string
  type: AchievementType
  earnedAt: number
}

export type UnlockedAchievement = EarnedAchievement & { name: string }

export type AchievementSnapshot = {
  earned: EarnedAchievement[]
  stats: Partial<Record<string, AchievementStats>>
  eligibleTracks: number
}
