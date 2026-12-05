import { useData } from '@/contexts/DataContext'
import loc from '@common/locale/locales'
import {
  ACHIEVEMENT_GROUPS,
  ENTRY_THRESHOLDS,
  STANDALONE_ACHIEVEMENTS,
  type AchievementGroup,
  type AchievementType,
} from '@common/models/achievement'
import type { UserInfo } from '@common/models/user'
import type { ComponentProps, ReactNode } from 'react'
import { twMerge } from 'tailwind-merge'
import RelativeDate from '../RelativeDate'
import { Progress } from '../ui/progress'
import { Spinner } from '../ui/spinner'
import AchievementIcon from './AchievementIcon'

type UserAchievementsProps = {
  user: UserInfo['id']
} & ComponentProps<'section'>

type AchievementCardProps = {
  type: AchievementType
  earnedAt: number | undefined
  label?: string
  children?: ReactNode
}

function AchievementCard({
  type,
  earnedAt,
  label,
  children,
}: Readonly<AchievementCardProps>) {
  return (
    <div className='flex items-center gap-3 rounded-sm border bg-background p-2'>
      <AchievementIcon type={type} locked={earnedAt === undefined} />
      <div className='flex min-w-0 flex-1 flex-col gap-1'>
        {label && (
          <span className='truncate text-xs text-muted-foreground uppercase'>
            {label}
          </span>
        )}
        <span className='truncate font-f1 text-sm font-bold uppercase'>
          {loc.no.achievement.names[type]}
        </span>
        <span className='text-xs text-muted-foreground'>
          {loc.no.achievement.descriptions[type]}
        </span>
        {children}
        <span className='truncate text-xs text-muted-foreground'>
          {earnedAt === undefined ? (
            loc.no.achievement.locked
          ) : (
            <>
              {loc.no.achievement.since}{' '}
              <RelativeDate date={new Date(earnedAt)} />
            </>
          )}
        </span>
      </div>
    </div>
  )
}

function entryProgress(type: AchievementType, entries: number) {
  const index = ENTRY_THRESHOLDS.findIndex(t => t.type === type)
  const start = ENTRY_THRESHOLDS[index - 1]?.threshold ?? 0
  const end = ENTRY_THRESHOLDS[index]?.threshold ?? 0
  return Math.min(100, Math.max(0, ((entries - start) / (end - start)) * 100))
}

type GroupCardProps = {
  group: AchievementGroup
  earned: Map<AchievementType, number>
  entries: number
}

function GroupCard({ group, earned, entries }: Readonly<GroupCardProps>) {
  const levels = ACHIEVEMENT_GROUPS[group]
  const highest = levels.findLastIndex(type => earned.has(type))
  const shown = levels[Math.max(highest, 0)]
  const next = ENTRY_THRESHOLDS.find(t => t.threshold > entries)
  const count =
    group === 'entries'
      ? `${entries}${next ? `/${next.threshold}` : ''}`
      : `${levels.filter(type => earned.has(type)).length}/${levels.length}`

  return (
    <AchievementCard
      type={shown}
      earnedAt={earned.get(shown)}
      label={loc.no.achievement.groups[group]}>
      <div className='flex items-center gap-2'>
        <div className='flex flex-1 gap-1'>
          {levels.map(type => (
            <Progress
              key={type}
              aria-label={loc.no.achievement.names[type]}
              value={
                group === 'entries'
                  ? entryProgress(type, entries)
                  : Number(earned.has(type)) * 100
              }
              className='h-1.5'
            />
          ))}
        </div>
        <span className='shrink-0 font-kh-interface text-xs text-muted-foreground tabular-nums'>
          {count}
        </span>
      </div>
    </AchievementCard>
  )
}

export default function UserAchievements({
  user,
  className,
  ...props
}: Readonly<UserAchievementsProps>) {
  const { achievements, isLoadingData } = useData()

  if (isLoadingData) return <Spinner className='size-4' />

  const earned = new Map(
    achievements.earned
      .filter(a => a.user === user)
      .map(a => [a.type, a.earnedAt])
  )
  const titles = STANDALONE_ACHIEVEMENTS.filter(type => earned.has(type))
  const groups: AchievementGroup[] = ['cmwc', 'tracks', 'entries']

  return (
    <section className={twMerge('flex flex-col gap-2', className)} {...props}>
      <h3>{loc.no.achievement.title}</h3>
      <div className='grid grid-cols-1 gap-2 sm:grid-cols-2'>
        {titles.map(type => (
          <AchievementCard key={type} type={type} earnedAt={earned.get(type)} />
        ))}
        {groups.map(group => (
          <GroupCard
            key={group}
            group={group}
            earned={earned}
            entries={achievements.entryCounts[user] ?? 0}
          />
        ))}
      </div>
    </section>
  )
}
