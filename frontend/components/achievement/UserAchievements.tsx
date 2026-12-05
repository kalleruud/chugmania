import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import {
  ACHIEVEMENT_GROUPS,
  EMPTY_STATS,
  getAchievementProgress,
  STANDALONE_ACHIEVEMENTS,
  type AchievementGroup,
  type AchievementProgress,
  type AchievementType,
} from '@common/models/achievement'
import type { UserInfo } from '@common/models/user'
import type { ComponentProps } from 'react'
import { twMerge } from 'tailwind-merge'
import { Progress } from '../ui/progress'
import { Spinner } from '../ui/spinner'
import { Tooltip, TooltipContent, TooltipTrigger } from '../ui/tooltip'
import AchievementIcon from './AchievementIcon'

const GROUPS: AchievementGroup[] = ['cmwc', 'tracks', 'entries']

type AchievementTileProps = {
  type: AchievementType
  unlocked: boolean
  progress?: AchievementProgress
}

function AchievementTile({
  type,
  unlocked,
  progress,
}: Readonly<AchievementTileProps>) {
  return (
    <div
      className={twMerge(
        'flex flex-col items-center gap-1 text-center',
        !unlocked && 'opacity-40'
      )}>
      <AchievementIcon type={type} className='size-16' />
      <span className='font-f1 text-sm font-bold uppercase'>
        {loc.no.achievement.names[type]}
      </span>
      <span className='text-xs text-muted-foreground'>
        {loc.no.achievement.descriptions[type]}
      </span>
      {progress && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className='w-full max-w-28 cursor-default py-1'>
              <Progress
                value={(progress.value / Math.max(progress.target, 1)) * 100}
                aria-valuetext={`${progress.value}/${progress.target}`}
                className='h-1.5'
              />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            {progress.value}/{progress.target}
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  )
}

type UserAchievementsProps = {
  user: UserInfo['id']
} & ComponentProps<'section'>

export default function UserAchievements({
  user,
  className,
  ...props
}: Readonly<UserAchievementsProps>) {
  const { achievements, isLoadingData } = useData()

  if (isLoadingData) return <Spinner className='size-4' />

  const held = new Set(
    achievements.earned.filter(a => a.user === user).map(a => a.type)
  )
  const stats = achievements.stats[user] ?? EMPTY_STATS
  const progressOf = (type: AchievementType) =>
    getAchievementProgress(type, stats, achievements.eligibleTracks)

  const groupTile = (group: AchievementGroup) => {
    const levels = ACHIEVEMENT_GROUPS[group]
    const reached = levels.findLastIndex(type => held.has(type))
    const shown = levels[Math.max(reached, 0)]
    const next = reached < 0 ? shown : (levels[reached + 1] ?? shown)
    return (
      <AchievementTile
        key={group}
        type={shown}
        unlocked={reached >= 0}
        progress={progressOf(next)}
      />
    )
  }

  return (
    <section className={twMerge('flex flex-col gap-4', className)} {...props}>
      <h3>{loc.no.achievement.title}</h3>
      <div className='grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3'>
        {STANDALONE_ACHIEVEMENTS.map(type => (
          <AchievementTile key={type} type={type} unlocked={held.has(type)} />
        ))}
        {GROUPS.map(groupTile)}
      </div>
    </section>
  )
}
