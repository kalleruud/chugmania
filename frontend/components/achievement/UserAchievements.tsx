import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import {
  ACHIEVEMENT_TYPES,
  EMPTY_STATS,
  getAchievementProgress,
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

type Tile = {
  type: AchievementType
  progress?: AchievementProgress
}

function completion({ progress }: Tile) {
  return progress ? progress.value / progress.target : 0
}

function byName(a: Tile, b: Tile) {
  return loc.no.achievement.names[a.type].localeCompare(
    loc.no.achievement.names[b.type]
  )
}

function AchievementTile({ type, progress }: Readonly<Tile>) {
  return (
    <div className='flex flex-col items-center gap-1 text-center'>
      <div
        className={twMerge(
          'flex flex-col items-center gap-1',
          progress && 'opacity-40'
        )}>
        <AchievementIcon type={type} className='size-10' />
        <span className='font-f1 text-xs font-bold uppercase'>
          {loc.no.achievement.names[type]}
        </span>
        <span className='text-xs text-muted-foreground'>
          {loc.no.achievement.descriptions[type]}
        </span>
      </div>
      {progress && (
        <Tooltip>
          <TooltipTrigger asChild>
            <div className='w-full max-w-24 cursor-default py-1'>
              <Progress
                value={(progress.value / progress.target) * 100}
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
  const unlocked: Tile[] = ACHIEVEMENT_TYPES.filter(type => held.has(type))
    .map(type => ({ type }))
    .toSorted(byName)
  const inProgress: Tile[] = ACHIEVEMENT_TYPES.filter(type => !held.has(type))
    .map(type => ({
      type,
      progress: getAchievementProgress(
        type,
        stats,
        achievements.eligibleTracks
      ),
    }))
    .filter(tile => completion(tile) > 0)
    .toSorted((a, b) => completion(b) - completion(a) || byName(a, b))
  const tiles = [...unlocked, ...inProgress]

  if (tiles.length === 0) return undefined

  return (
    <section className={twMerge('flex flex-col gap-4', className)} {...props}>
      <h3>{loc.no.achievement.title}</h3>
      <div className='grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4'>
        {tiles.map(tile => (
          <AchievementTile key={tile.type} {...tile} />
        ))}
      </div>
    </section>
  )
}
