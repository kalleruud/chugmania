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

export const ENTRY_THRESHOLDS: { type: AchievementType; threshold: number }[] =
  [
    { type: 'chugger', threshold: 20 },
    { type: 'chugster', threshold: 50 },
    { type: 'chugtender', threshold: 75 },
    { type: 'chugmaniac', threshold: 100 },
  ]

export type UserAchievement = typeof userAchievements.$inferSelect

export type EarnedAchievement = {
  user: string
  type: AchievementType
  earnedAt: number
}

export type UnlockedAchievement = EarnedAchievement & { name: string }

export type AchievementSnapshot = {
  earned: EarnedAchievement[]
  entryCounts: Record<string, number>
}
